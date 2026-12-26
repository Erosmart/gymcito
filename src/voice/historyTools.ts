/**
 * Historial para el coach de voz: qué hizo el usuario en sesiones anteriores.
 *
 * Funciones puras sobre el estado de la app (sin store ni red) para poder probarlas solas
 * (scripts/check-coach-context.ts). clientTools.ts las expone como herramientas del agente:
 * get_exercise_history, get_recent_sessions y get_progress_summary.
 *
 * Las respuestas las lee el modelo: números y campos cortos, no prosa, y listas con tope.
 * Formato de series: "3x10@40kg" = 3 series de 10 repeticiones con 40 kg; "12@0kg" = una serie
 * sin carga; "2x30s" = 2 series de 30 segundos.
 */
import type { AppLanguage, AppState, LoggedSet, Session, WheyTiming } from '../types/gym';
import {
  computeExerciseRecords,
  computeExerciseSuggestion,
  estimate1RM,
  getExerciseHistory,
  getExerciseRatingInSession,
  getSessionAverageEffort,
  getTodayISO,
  getWeeklyWeightAverage,
} from '../utils/calculations';
import { compactSets, setToken } from './compactSets';
import { matchExercise, normalizeText } from './matchExercise';

export { compactSets };

export const HISTORY_MAX_SESSIONS = 6;
export const RECENT_MAX_SESSIONS = 6;
const NOTE_MAX = 140;

// ---------------------------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------------------------
export function daysAgo(dateISO: string, today: string = getTodayISO()): number {
  const a = new Date(`${dateISO}T12:00:00`).getTime();
  const b = new Date(`${today}T12:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function weekday(dateISO: string, language: AppLanguage): string {
  return new Date(`${dateISO}T12:00:00`).toLocaleDateString(language === 'es' ? 'es-AR' : 'en-US', {
    weekday: 'long',
  });
}

/** { date, weekday, days_ago }: el modelo arma "el martes" o "hace 10 días" con esto. */
export function when(dateISO: string, language: AppLanguage, today: string = getTodayISO()) {
  return { date: dateISO, weekday: weekday(dateISO, language), days_ago: daysAgo(dateISO, today) };
}

// ---------------------------------------------------------------------------------------------
// Series (formato compartido con coachContext, que va en el bundle principal)
// ---------------------------------------------------------------------------------------------
/** Mejor serie (mayor 1RM estimado; si no hay peso, más repes o más segundos). */
function bestSet(sets: LoggedSet[], isTime: boolean): { set: LoggedSet; e1rm: number } | null {
  let best: { set: LoggedSet; e1rm: number; score: number } | null = null;
  for (const s of sets) {
    const e1rm = estimate1RM(s.weightKg, s.reps);
    const score = isTime ? (s.durationSec ?? 0) + (s.weightKg ?? 0) / 100 : e1rm || (s.reps ?? 0) / 1000;
    if (!best || score > best.score) best = { set: s, e1rm, score };
  }
  return best ? { set: best.set, e1rm: best.e1rm } : null;
}

const clip = (t: string | undefined | null) => {
  const v = (t ?? '').trim();
  return v.length > NOTE_MAX ? `${v.slice(0, NOTE_MAX - 1)}…` : v;
};

function setNotes(sets: LoggedSet[]): string | null {
  const notes = [...new Set(sets.map((s) => clip(s.note)).filter(Boolean))];
  return notes.length ? notes.join(' | ') : null;
}

function wheyBefore(w: WheyTiming | null): boolean | null {
  if (w === null) return null;
  return w === 'antes' || w === 'ambos';
}

const clampLimit = (value: unknown, def: number, max: number) => {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(1, Math.round(n)));
};

// ---------------------------------------------------------------------------------------------
// get_exercise_history
// ---------------------------------------------------------------------------------------------
export interface HistoryOptions {
  limit?: unknown;
  /** Sesión en curso: no cuenta como "la vez pasada". */
  excludeSessionId?: string | null;
  preferredIds?: string[];
  language: AppLanguage;
  today?: string;
}

export function exerciseHistory(state: AppState, query: string, opts: HistoryOptions) {
  const { language } = opts;
  const today = opts.today ?? getTodayISO();
  const limit = clampLimit(opts.limit, 3, HISTORY_MAX_SESSIONS);
  if (!query.trim()) return { ok: false, error: 'missing_exercise' };

  const match = matchExercise(query, state.exercises, opts.preferredIds ?? []);
  if (match.status !== 'match' || !match.exercise) {
    return {
      ok: false,
      error: match.status === 'ambiguous' ? 'ambiguous_exercise' : 'exercise_not_found',
      candidates: match.candidates.map((e) => e.name),
      hint:
        match.candidates.length > 0
          ? 'Preguntale cuál de estos.'
          : 'No está en el catálogo: pedile que lo diga de otra forma.',
    };
  }
  const ex = match.exercise;
  const isTime = ex.measureType === 'time';
  const sessions = state.sessions.filter((s) => s.id !== opts.excludeSessionId);
  const history = getExerciseHistory(ex.id, sessions);

  if (history.length === 0) {
    return {
      ok: true,
      exercise: ex.name,
      measure: ex.measureType,
      today,
      times_done: 0,
      sessions: [],
      hint: 'Nunca lo registró: decíselo y ofrecé arrancar con un peso cómodo.',
    };
  }

  const shown = history.slice(0, limit).map(({ session, sets }) => {
    const best = bestSet(sets, isTime);
    const rating = getExerciseRatingInSession(session, ex.id);
    return {
      ...when(session.date, language, today),
      day: session.routineDayName,
      sets: compactSets(sets, ex),
      n_sets: sets.length,
      top_set: best ? setToken(best.set, isTime) : null,
      e1rm_kg: best && best.e1rm > 0 ? best.e1rm : null,
      effort: rating?.effort ?? null,
      enjoyment: rating?.enjoyment ?? null,
      notes: setNotes(sets),
      to_confirm: sets.some((s) => s.toConfirm) || undefined,
    };
  });

  // Tendencia del 1RM estimado en las últimas sesiones (vieja → nueva).
  const trendPoints = history
    .slice(0, 6)
    .map(({ session, sets }) => ({ date: session.date, e1rm: bestSet(sets, isTime)?.e1rm ?? 0 }))
    .filter((p) => p.e1rm > 0)
    .reverse();
  let trend: 'up' | 'flat' | 'down' | null = null;
  if (trendPoints.length >= 2) {
    const first = trendPoints[0].e1rm;
    const last = trendPoints[trendPoints.length - 1].e1rm;
    const delta = (last - first) / first;
    trend = delta > 0.025 ? 'up' : delta < -0.025 ? 'down' : 'flat';
  }

  const record = computeExerciseRecords(sessions)[ex.id];
  const suggestion = computeExerciseSuggestion(ex, state.sessions, opts.excludeSessionId ?? undefined, language);

  return {
    ok: true,
    exercise: ex.name,
    measure: ex.measureType,
    today,
    times_done: history.length,
    first_done: history[history.length - 1].session.date,
    sessions: shown,
    best: record
      ? {
          weight_kg: record.bestWeightKg,
          reps: record.bestWeightReps,
          date: record.bestWeightDate,
          e1rm_kg: record.best1RM || null,
          e1rm_date: record.best1RM ? record.best1RMDate : null,
        }
      : null,
    e1rm_trend: trendPoints.length >= 2 ? { points: trendPoints, direction: trend } : null,
    next_time: {
      weight_kg: suggestion.recommendedWeightKg,
      reps: suggestion.recommendedReps,
      action: suggestion.action,
      reason: suggestion.reason,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// get_recent_sessions
// ---------------------------------------------------------------------------------------------
export interface RecentOptions {
  limit?: unknown;
  routineDay?: string;
  excludeSessionId?: string | null;
  language: AppLanguage;
  today?: string;
}

const SPLIT_WORDS: Record<string, Session['splitGroup']> = {
  superior: 'upper',
  upper: 'upper',
  arriba: 'upper',
  inferior: 'lower',
  lower: 'lower',
  piernas: 'lower',
  pierna: 'lower',
  legs: 'lower',
  full: 'full',
  completo: 'full',
};

/** ¿El día (de una sesión o de la rutina) es el que nombró? "superior B", "piernas"… */
export function matchesDay(session: Pick<Session, 'routineDayName' | 'splitGroup'>, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const name = normalizeText(session.routineDayName);
  if (name.includes(q) || q.includes(name)) return true;
  const words = q.split(' ');
  const split = words.map((w) => SPLIT_WORDS[w]).find(Boolean);
  // "superior B" → el grupo y además la letra/número si la dijo.
  const tag = words.find((w) => w.length <= 2 && /^[a-z0-9]+$/.test(w) && !['de', 'el', 'la'].includes(w));
  if (split && session.splitGroup === split) {
    return !tag || name.split(' ').includes(tag);
  }
  return false;
}

export function recentSessions(state: AppState, opts: RecentOptions) {
  const { language } = opts;
  const today = opts.today ?? getTodayISO();
  const limit = clampLimit(opts.limit, 3, RECENT_MAX_SESSIONS);
  const exName = (id: string) => state.exercises.find((e) => e.id === id)?.name ?? id;
  const exById = (id: string) => state.exercises.find((e) => e.id === id);

  const finished = state.sessions
    .filter((s) => s.endTime && s.id !== opts.excludeSessionId)
    .sort((a, b) => b.startTime.localeCompare(a.startTime));
  const dayQuery = (opts.routineDay ?? '').trim();
  const filtered = dayQuery ? finished.filter((s) => matchesDay(s, dayQuery)) : finished;

  if (filtered.length === 0) {
    return {
      ok: true,
      today,
      total: 0,
      sessions: [],
      ...(dayQuery
        ? {
            day_filter: dayQuery,
            days_logged: [...new Set(finished.map((s) => s.routineDayName))].slice(0, 8),
            hint: 'No hay sesiones de ese día: nombrá los que sí hay.',
          }
        : { hint: 'Todavía no terminó ninguna sesión.' }),
    };
  }

  const sessions = filtered.slice(0, limit).map((s) => {
    const blocks = s.blocks.filter((b) => b.sets.length > 0);
    const exercises = blocks.slice(0, 12).map((b) => {
      const ids = [...new Set(b.sets.map((x) => x.exerciseId))];
      return {
        name: (ids.length ? ids : b.exerciseIds).map(exName).join(' + '),
        sets:
          ids.length > 1
            ? ids.map((id) => `${exName(id)}: ${compactSets(b.sets.filter((x) => x.exerciseId === id), exById(id))}`).join('; ')
            : compactSets(b.sets, exById(ids[0])),
        effort: b.effort ?? null,
        enjoyment: b.enjoyment ?? null,
        notes: setNotes(b.sets),
      };
    });
    return {
      ...when(s.date, language, today),
      day: s.routineDayName,
      split: s.splitGroup,
      duration_min: s.durationMin,
      total_sets: blocks.reduce((n, b) => n + b.sets.length, 0),
      avg_effort: getSessionAverageEffort(s),
      exhaustion: s.exhaustion,
      ate_before: s.ateBefore,
      whey_before: wheyBefore(s.wheyTiming),
      exercises,
      more_exercises: blocks.length > 12 ? blocks.length - 12 : undefined,
      notes: clip(s.notes) || null,
    };
  });

  return { ok: true, today, total: filtered.length, sessions };
}

// ---------------------------------------------------------------------------------------------
// get_progress_summary
// ---------------------------------------------------------------------------------------------
const localISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function mondayOf(dateISO: string): string {
  const d = new Date(`${dateISO}T12:00:00`);
  const dow = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - dow);
  return localISO(d);
}

function addDays(dateISO: string, n: number): string {
  const d = new Date(`${dateISO}T12:00:00`);
  d.setDate(d.getDate() + n);
  return localISO(d);
}

export function progressSummary(state: AppState, language: AppLanguage, today: string = getTodayISO()) {
  const finished = state.sessions.filter((s) => s.endTime);
  const routine = state.routines.find((r) => r.id === state.activeRoutineId) ?? state.routines[0];
  const planPerWeek = state.profile.trainingDaysPerWeek ?? routine?.days.length ?? null;

  const weekStart = mondayOf(today);
  const weeks = [0, 1, 2, 3].map((i) => {
    const start = addDays(weekStart, -7 * i);
    const end = addDays(start, 7);
    return {
      week_start: start,
      sessions: finished.filter((s) => s.date >= start && s.date < end).length,
    };
  });

  // Peso corporal: último, promedio de la última semana y cambio contra ~30 días antes.
  const weights = state.measurements
    .filter((m) => m.weightKg !== null)
    .sort((a, b) => b.date.localeCompare(a.date));
  const latest = weights[0];
  const monthAgo = latest ? weights.find((m) => daysAgo(m.date, latest.date) >= 25) : undefined;
  const weekly = getWeeklyWeightAverage(state.measurements);

  // Récords: los ejercicios cuyo mejor 1RM estimado es más reciente.
  const records = Object.values(computeExerciseRecords(finished))
    .filter((r) => r.best1RM > 0)
    .sort((a, b) => b.best1RMDate.localeCompare(a.best1RMDate))
    .slice(0, 5)
    .map((r) => ({
      exercise: state.exercises.find((e) => e.id === r.exerciseId)?.name ?? r.exerciseId,
      best_weight_kg: r.bestWeightKg,
      reps: r.bestWeightReps,
      e1rm_kg: r.best1RM,
      ...when(r.best1RMDate, language, today),
    }));

  const inWeek = (date: string) => date >= weekStart && date <= today;
  const proteinWeek = state.proteinLogs.filter((p) => inWeek(p.date));
  const creatineWeek = (state.creatineLogs ?? []).filter((c) => inWeek(c.date));
  const last = [...finished].sort((a, b) => b.startTime.localeCompare(a.startTime))[0];

  return {
    ok: true,
    today,
    sessions_total: finished.length,
    last_session: last ? { ...when(last.date, language, today), day: last.routineDayName } : null,
    this_week: { sessions: weeks[0].sessions, planned: planPerWeek, week_start: weekStart },
    last_4_weeks: weeks,
    body_weight: latest
      ? {
          latest_kg: latest.weightKg,
          latest_date: latest.date,
          week_avg_kg: weekly.average,
          change_vs_month_ago_kg:
            monthAgo && monthAgo.weightKg !== null && latest.weightKg !== null
              ? Math.round((latest.weightKg - monthAgo.weightKg) * 10) / 10
              : null,
          month_ago_date: monthAgo?.date ?? null,
        }
      : null,
    recent_prs: records,
    protein_goal_days_this_week: proteinWeek.filter((p) => p.reachedGoal).length,
    creatine_days_this_week: creatineWeek.filter((c) => c.taken).length,
  };
}
