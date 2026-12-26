/**
 * Contexto que recibe el coach de voz al conectarse, para que hable primero y proponga el paso
 * siguiente ("Hoy te toca Superior A… arrancamos con press militar, 3 de 10 con 7,5 kilos").
 *
 * Es una función pura sobre el estado de la app: no toca el store ni la red, así se puede probar
 * sola (scripts/check-coach-context.mjs) y se arma en el momento de tocar el micrófono.
 */
import type { AppLanguage, AppState, Exercise, Routine, RoutineDay, Session } from '../types/gym';
import { computeExerciseSuggestion, getLastExercisePerformance, getTodayISO } from '../utils/calculations';
import { compactSets } from './compactSets';

export type CoachCase = 'in_session' | 'trained_today' | 'propose_day' | 'no_routine';

export interface CoachContext {
  case: CoachCase;
  firstMessage: string;
  /** Variables dinámicas del agente de ElevenLabs ({{today_plan}}, etc. en el prompt). */
  dynamicVariables: {
    today_plan: string;
    next_exercise: string;
    session_state: string;
    last_session: string;
    /** Lo que hizo la última vez en el próximo ejercicio ("2026-12-19: 3x10@40kg"). */
    next_last_time: string;
  };
}

export interface NextStep {
  exercise: Exercise;
  setsLeft: number;
  setsPlanned: number;
  reps: string;
  weightKg: number | null;
}

/** Última vez (startTime) que se terminó una sesión de ese día. Las cargadas por chat a veces solo traen el nombre. */
export function lastDoneAt(day: RoutineDay, finished: Session[]): string {
  const name = day.name.toLowerCase();
  const hit = finished.find(
    (s) => s.routineDayId === day.id || (!s.routineDayId && s.routineDayName.toLowerCase().startsWith(name))
  );
  return hit?.startTime ?? '';
}

/**
 * Día que toca hoy en una rutina, sin sesión en curso.
 * Si la rutina tiene días de tren superior e inferior, se alternan: después de una sesión de
 * superior (de la rutina que sea, o libre) va inferior y al revés; entre los días de ese grupo,
 * el que se hizo hace más tiempo. Si no, sigue el orden de la rutina.
 */
export function pickNextRoutineDay(routine: Routine, sessions: Session[]): RoutineDay | undefined {
  const days = [...routine.days].sort((a, b) => a.order - b.order);
  if (days.length === 0) return undefined;
  const finished = sessions
    .filter((s) => s.endTime)
    .sort((a, b) => b.startTime.localeCompare(a.startTime));
  const last = finished[0];
  const hasSplit = days.some((d) => d.splitGroup === 'upper') && days.some((d) => d.splitGroup === 'lower');
  if (last && hasSplit && (last.splitGroup === 'upper' || last.splitGroup === 'lower')) {
    const want = last.splitGroup === 'upper' ? 'lower' : 'upper';
    return days
      .filter((d) => d.splitGroup === want)
      .sort((a, b) => lastDoneAt(a, finished).localeCompare(lastDoneAt(b, finished)) || a.order - b.order)[0];
  }
  const lastInRoutine = finished.find((s) => s.routineId === routine.id && s.routineDayId);
  if (!lastInRoutine) return days[0];
  const idx = days.findIndex((d) => d.id === lastInRoutine.routineDayId);
  return idx < 0 ? days[0] : days[(idx + 1) % days.length];
}

/** Día de la rutina que toca: el de la sesión en curso o el que sigue según pickNextRoutineDay. */
export function pickDayForToday(state: AppState, session: Session | null): RoutineDay | undefined {
  const routine = state.routines.find((r) => r.id === state.activeRoutineId) ?? state.routines[0];
  if (!routine || routine.days.length === 0) return undefined;
  if (session?.routineDayId) {
    const d = routine.days.find((x) => x.id === session.routineDayId);
    if (d) return d;
  }
  return pickNextRoutineDay(routine, state.sessions);
}

function activeSession(state: AppState): Session | null {
  if (!state.activeSessionId) return null;
  const s = state.sessions.find((x) => x.id === state.activeSessionId);
  return s && !s.endTime ? s : null;
}

const SPLIT_ES: Record<Session['splitGroup'], string> = {
  upper: 'tren superior',
  lower: 'tren inferior',
  full: 'cuerpo completo',
};
const SPLIT_EN: Record<Session['splitGroup'], string> = {
  upper: 'upper body',
  lower: 'lower body',
  full: 'full body',
};
const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function daysBetween(fromISO: string, toISO: string): number {
  const a = new Date(`${fromISO}T12:00:00`).getTime();
  const b = new Date(`${toISO}T12:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

function relativeDay(dateISO: string, today: string, es: boolean): string {
  const d = daysBetween(dateISO, today);
  if (d <= 0) return es ? 'hoy' : 'today';
  if (d === 1) return es ? 'ayer' : 'yesterday';
  if (d < 7) {
    const weekday = new Date(`${dateISO}T12:00:00`).toLocaleDateString(es ? 'es-AR' : 'en-US', {
      weekday: 'long',
    });
    return es ? `el ${weekday}` : `on ${weekday}`;
  }
  if (d < 15) return es ? `hace ${d} días` : `${d} days ago`;
  return es ? 'hace más de dos semanas' : 'more than two weeks ago';
}

/** "7,5 kilos" / "7.5 kilos": así lo lee bien la voz. */
function spokenKg(kg: number, es: boolean): string {
  const n = Number.isInteger(kg) ? String(kg) : String(kg).replace('.', es ? ',' : '.');
  return es ? `${n} kilos` : `${n} kilos`;
}

function repsFor(day: RoutineDay | undefined, ex: Exercise, es: boolean): string {
  const p = day?.exercises.find((x) => x.exerciseId === ex.id);
  if (ex.measureType === 'time') return `${p?.targetTimeSec ?? ex.defaultTimeSec ?? 30} s`;
  const min = p?.repMin ?? ex.defaultRepMin;
  const max = p?.repMax ?? ex.defaultRepMax;
  if (min && max && min !== max) return es ? `${min} a ${max}` : `${min} to ${max}`;
  return String(max ?? min ?? 10);
}

/** Próximo ejercicio del plan con series pendientes (el que está a medias cuenta primero en orden). */
export function nextStep(
  state: AppState,
  day: RoutineDay | undefined,
  session: Session | null,
  language: AppLanguage
): NextStep | null {
  if (!day) return null;
  const done = new Map<string, number>();
  for (const b of session?.blocks ?? []) {
    for (const s of b.sets) done.set(s.exerciseId, (done.get(s.exerciseId) ?? 0) + 1);
  }
  const planned = [...day.exercises];
  for (const p of planned) {
    const ex = state.exercises.find((e) => e.id === p.exerciseId);
    if (!ex) continue;
    const doneSets = done.get(ex.id) ?? 0;
    if (doneSets >= p.sets) continue;
    const suggestion = computeExerciseSuggestion(ex, state.sessions, session?.id, language);
    return {
      exercise: ex,
      setsLeft: p.sets - doneSets,
      setsPlanned: p.sets,
      reps: repsFor(day, ex, language === 'es'),
      weightKg: suggestion.recommendedWeightKg,
    };
  }
  return null;
}

function describeStep(step: NextStep, es: boolean, partial: boolean): string {
  const count = `${step.setsLeft} ${es ? (step.setsLeft === 1 ? 'serie' : 'series') : step.setsLeft === 1 ? 'set' : 'sets'}`;
  const series = partial ? (es ? `te faltan ${count}` : `${count} left`) : count;
  const reps =
    step.exercise.measureType === 'time'
      ? step.reps
      : es
        ? `de ${step.reps}`
        : `of ${step.reps}`;
  const weight =
    step.weightKg && step.weightKg > 0 ? (es ? ` con ${spokenKg(step.weightKg, es)}` : ` with ${spokenKg(step.weightKg, es)}`) : '';
  return `${step.exercise.name}, ${series} ${reps}${weight}`;
}

export function buildCoachContext(
  state: AppState,
  language: AppLanguage,
  now: Date = new Date()
): CoachContext {
  const es = language === 'es';
  const today = getTodayISO();
  const name = state.profile.name?.trim() || (es ? 'crack' : 'champ');
  const session = activeSession(state);
  const day = pickDayForToday(state, session);
  const finished = state.sessions
    .filter((s) => s.endTime && s.id !== session?.id)
    .sort((a, b) => b.startTime.localeCompare(a.startTime));
  const lastFinished = finished[0] ?? null;
  const trainedToday = !session && lastFinished?.date === today;

  // Último día igual al que toca, para "la última vez fue el martes".
  // Las sesiones viejas (cargadas por chat) a veces solo tienen el nombre del día.
  const dayName = day?.name.toLowerCase();
  const lastSameDay = day
    ? finished.find(
        (s) =>
          s.routineDayId === day.id ||
          (!s.routineDayId && dayName ? s.routineDayName.toLowerCase().startsWith(dayName) : false)
      ) ?? null
    : null;

  const plannedList = day
    ? [...day.exercises]
        .map((p) => state.exercises.find((e) => e.id === p.exerciseId)?.name)
        .filter(Boolean)
        .join(', ')
    : '';

  const step = nextStep(state, day, session, language);
  const partial = Boolean(
    step && session?.blocks.some((b) => b.sets.some((s) => s.exerciseId === step.exercise.id))
  );

  const last_session = lastFinished
    ? es
      ? `${lastFinished.routineDayName}, ${relativeDay(lastFinished.date, today, true)} (${lastFinished.date})`
      : `${lastFinished.routineDayName}, ${relativeDay(lastFinished.date, today, false)} (${lastFinished.date})`
    : es
      ? 'todavía no hay sesiones registradas'
      : 'no sessions logged yet';

  const today_plan = day
    ? es
      ? `Toca ${day.name}: ${plannedList}.`
      : `Today is ${day.name}: ${plannedList}.`
    : es
      ? 'No hay rutina activa con días cargados.'
      : 'No active routine with days.';

  const next_exercise = step
    ? describeStep(step, es, partial)
    : es
      ? 'nada pendiente del plan'
      : 'nothing left in the plan';

  let session_state: string;
  if (session) {
    const doneSets = session.blocks.reduce((n, b) => n + b.sets.length, 0);
    const minutes = Math.max(0, Math.round((now.getTime() - new Date(session.startTime).getTime()) / 60000));
    session_state = es
      ? `Sesión en curso: ${session.routineDayName}, ${doneSets} ${doneSets === 1 ? 'serie cargada' : 'series cargadas'}, ${minutes} minutos.`
      : `Session in progress: ${session.routineDayName}, ${doneSets} ${doneSets === 1 ? 'set' : 'sets'} logged, ${minutes} minutes.`;
  } else if (trainedToday) {
    session_state = es
      ? `Hoy ya entrenó (${lastFinished?.routineDayName}). No hay sesión abierta.`
      : `Already trained today (${lastFinished?.routineDayName}). No open session.`;
  } else {
    session_state = es ? 'No hay sesión en curso.' : 'No session in progress.';
  }

  let coachCase: CoachCase;
  let firstMessage: string;
  if (session) {
    coachCase = 'in_session';
    firstMessage = step
      ? es
        ? `Seguimos con ${session.routineDayName}, ${name}. Te toca ${describeStep(step, true, false)}. ¿Dale?`
        : `Let's keep going with ${session.routineDayName}, ${name}. Next up: ${describeStep(step, false, false)}. Ready?`
      : es
        ? `Ya hiciste todo lo de ${session.routineDayName}, ${name}. ¿Agregamos algo o cerramos la sesión?`
        : `You've done everything for ${session.routineDayName}, ${name}. Add something or wrap up?`;
  } else if (trainedToday) {
    coachCase = 'trained_today';
    firstMessage = es
      ? `¡Bien ahí, ${name}! Hoy ya entrenaste ${lastFinished?.routineDayName}. ¿Querés anotar tu peso o la proteína del día?`
      : `Nice work, ${name}! You already trained ${lastFinished?.routineDayName} today. Want to log your weight or protein?`;
  } else if (day && step) {
    coachCase = 'propose_day';
    const when = lastSameDay
      ? es
        ? ` La última vez fue ${relativeDay(lastSameDay.date, today, true)}.`
        : ` Last time was ${relativeDay(lastSameDay.date, today, false)}.`
      : '';
    // Por qué toca este día: lo último que entrenó (se alterna superior e inferior).
    const why = lastFinished
      ? es
        ? ` ${capitalize(relativeDay(lastFinished.date, today, true))} hiciste ${SPLIT_ES[lastFinished.splitGroup]}, así que`
        : ` You did ${SPLIT_EN[lastFinished.splitGroup]} ${relativeDay(lastFinished.date, today, false)}, so`
      : '';
    firstMessage = es
      ? `Hola ${name}.${why} ${why ? 'hoy' : 'Hoy'} te toca ${day.name}.${when} Arrancamos con ${describeStep(step, true, false)}. ¿Dale, o preferís otra cosa?`
      : `Hi ${name}.${why} ${why ? 'today' : 'Today'} is ${day.name}.${when} Let's start with ${describeStep(step, false, false)}. Ready, or want something else?`;
  } else {
    coachCase = 'no_routine';
    firstMessage = es
      ? `Hola ${name}. ¿Qué querés entrenar hoy?`
      : `Hi ${name}. What do you want to train today?`;
  }

  const lastPerf = step ? getLastExercisePerformance(step.exercise.id, state.sessions, session?.id) : null;
  const next_last_time =
    step && lastPerf
      ? `${step.exercise.name} ${lastPerf.session.date} (${relativeDay(lastPerf.session.date, today, es)}): ${compactSets(lastPerf.sets, step.exercise)}`
      : step
        ? es
          ? `${step.exercise.name}: nunca registrado`
          : `${step.exercise.name}: never logged`
        : es
          ? 'sin datos'
          : 'no data';

  return {
    case: coachCase,
    firstMessage,
    dynamicVariables: { today_plan, next_exercise, session_state, last_session, next_last_time },
  };
}
