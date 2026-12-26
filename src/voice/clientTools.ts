/**
 * Herramientas de cliente del agente de voz: el agente de ElevenLabs las llama y se ejecutan acá,
 * en el navegador, sobre el store de siempre (lo mismo que hacen los botones de la pantalla Hoy).
 * Los nombres tienen que coincidir con los de scripts/create-voice-agent.mjs.
 *
 * Cada herramienta devuelve un texto JSON corto que lee el modelo para contestar.
 */
import type { GymStore } from '../store/useGymStore';
import type {
  AppLanguage,
  Enjoyment,
  Exercise,
  LoggedSet,
  RoutineDay,
  Session,
  SessionBlock,
} from '../types/gym';
import {
  computeExerciseSuggestion,
  getExerciseRatingInSession,
  getLastExercisePerformance,
  getTodayISO,
  uid,
} from '../utils/calculations';
import { nextStep, pickDayForToday } from './coachContext';
import { compactSets, exerciseHistory, progressSummary, recentSessions, when } from './historyTools';
import { matchExercise } from './matchExercise';

/**
 * El store se actualiza con setState: entre dos herramientas seguidas puede que React todavía no
 * haya vuelto a renderizar. Por eso recordamos acá la sesión y los bloques que creó la voz.
 */
export interface VoiceToolMemory {
  sessionId: string | null;
  /** exerciseId → bloque que la voz creó o usó por última vez. */
  blocks: Map<string, { sessionId: string; blockId: string; setsCount: number }>;
  lastBlock: { sessionId: string; blockId: string; exerciseId: string } | null;
  /** Bloques creados por la voz que el store todavía puede no mostrar. */
  createdBlocks: Map<string, SessionBlock>;
}

export function createVoiceToolMemory(): VoiceToolMemory {
  return { sessionId: null, blocks: new Map(), lastBlock: null, createdBlocks: new Map() };
}

export type ClientToolHandler = (params: Record<string, unknown>) => Promise<string>;

const ok = (data: Record<string, unknown>) => JSON.stringify({ ok: true, ...data });
const fail = (error: string, data: Record<string, unknown> = {}) =>
  JSON.stringify({ ok: false, error, ...data });

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function bool(value: unknown): boolean | null {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function formatSets(sets: LoggedSet[], exercise?: Exercise): string {
  return sets
    .map((s) => {
      if (exercise?.measureType === 'time' || (s.reps === null && s.durationSec !== null)) {
        return `${s.durationSec ?? '?'}s${s.weightKg ? ` con ${s.weightKg}kg` : ''}`;
      }
      return `${s.reps ?? '?'}x${s.weightKg ?? '?'}kg`;
    })
    .join(', ');
}

function repTarget(day: RoutineDay | undefined, exercise: Exercise): string {
  const planned = day?.exercises.find((p) => p.exerciseId === exercise.id);
  if (exercise.measureType === 'time') {
    return `${planned?.targetTimeSec ?? exercise.defaultTimeSec ?? 30} s`;
  }
  const min = planned?.repMin ?? exercise.defaultRepMin;
  const max = planned?.repMax ?? exercise.defaultRepMax;
  if (min && max && min !== max) return `${min}-${max} reps`;
  return `${max ?? min ?? 10} reps`;
}

export function createClientTools(
  getStore: () => GymStore,
  memory: VoiceToolMemory,
  language: AppLanguage
): Record<string, ClientToolHandler> {
  const state = () => getStore().state;

  const exerciseById = (id: string) => state().exercises.find((e) => e.id === id);

  /** Sesión en curso según el store, o la que la voz acaba de crear. */
  const currentSession = (): Session | null => {
    const s = state();
    const id = s.activeSessionId ?? memory.sessionId;
    if (!id) return null;
    const session = s.sessions.find((x) => x.id === id) ?? null;
    if (session && session.endTime) return null;
    return session;
  };
  const currentSessionId = (): string | null => {
    const session = currentSession();
    if (session) return session.id;
    // Recién creada: el store todavía no la muestra.
    if (memory.sessionId && !state().sessions.some((s) => s.id === memory.sessionId)) {
      return memory.sessionId;
    }
    return null;
  };

  const activeRoutine = () => {
    const s = state();
    return s.routines.find((r) => r.id === s.activeRoutineId) ?? s.routines[0];
  };

  /** Día que toca: el de la sesión en curso, o el siguiente al último entrenado de la rutina. */
  const dayForToday = (): RoutineDay | undefined => pickDayForToday(state(), currentSession());

  const startSessionInternal = (
    dayName: string,
    pre: { ateBefore: boolean | null; wheyBefore: boolean | null } = { ateBefore: null, wheyBefore: null }
  ): { sessionId: string; dayName: string; created: boolean } => {
    const existing = currentSessionId();
    if (existing) {
      const session = currentSession();
      return { sessionId: existing, dayName: session?.routineDayName ?? dayName, created: false };
    }
    const store = getStore();
    const routine = activeRoutine();
    const wantsFree = /libre|free/i.test(dayName);
    let day: RoutineDay | undefined;
    if (!wantsFree && dayName && routine) {
      const q = dayName.toLowerCase();
      day =
        routine.days.find((d) => d.name.toLowerCase() === q) ??
        routine.days.find((d) => d.name.toLowerCase().includes(q) || q.includes(d.name.toLowerCase()));
    }
    if (!wantsFree && !day) day = dayForToday();

    const name = day?.name ?? (language === 'es' ? 'Sesión libre' : 'Free session');
    const sessionId = store.startSession({
      routineId: day ? routine?.id : undefined,
      routineDayId: day?.id,
      routineDayName: name,
      splitGroup: day?.splitGroup ?? 'full',
      ateBefore: pre.ateBefore,
      wheyTiming: pre.wheyBefore === null ? null : pre.wheyBefore ? 'antes' : 'no',
      intro:
        language === 'es'
          ? { text: `Arrancamos ${name}.`, detail: 'Sesión iniciada por voz.' }
          : { text: `Starting ${name}.`, detail: 'Session started by voice.' },
    });
    memory.sessionId = sessionId;
    memory.blocks.clear();
    memory.createdBlocks.clear();
    memory.lastBlock = null;
    return { sessionId, dayName: name, created: true };
  };

  const preferredIds = (): string[] => dayForToday()?.exercises.map((p) => p.exerciseId) ?? [];

  const resolveExercise = (name: string) => {
    const result = matchExercise(name, state().exercises, preferredIds());
    return result;
  };

  /** Bloque del ejercicio en la sesión: el que recordamos, o el último del store. */
  const findBlock = (
    sessionId: string,
    exerciseId: string | null
  ): { blockId: string; exerciseId: string; block?: SessionBlock } | null => {
    const session = state().sessions.find((s) => s.id === sessionId);
    if (exerciseId) {
      const remembered = memory.blocks.get(exerciseId);
      if (remembered && remembered.sessionId === sessionId) {
        const block = session?.blocks.find((b) => b.id === remembered.blockId);
        return { blockId: remembered.blockId, exerciseId, block };
      }
      const block = [...(session?.blocks ?? [])]
        .reverse()
        .find((b) => b.exerciseIds.includes(exerciseId) && b.sets.length > 0);
      return block ? { blockId: block.id, exerciseId, block } : null;
    }
    if (memory.lastBlock && memory.lastBlock.sessionId === sessionId) {
      const block = session?.blocks.find((b) => b.id === memory.lastBlock?.blockId);
      return { blockId: memory.lastBlock.blockId, exerciseId: memory.lastBlock.exerciseId, block };
    }
    const block = [...(session?.blocks ?? [])].reverse().find((b) => b.sets.length > 0);
    return block ? { blockId: block.id, exerciseId: block.exerciseIds[0], block } : null;
  };

  // ------------------------------------------------------------------------------------------
  const get_today_context: ClientToolHandler = async () => {
    const s = state();
    const routine = activeRoutine();
    const day = dayForToday();
    const session = currentSession();
    const today = getTodayISO();

    const planned = (day?.exercises ?? []).map((p) => {
      const ex = exerciseById(p.exerciseId);
      if (!ex) return null;
      const last = getLastExercisePerformance(ex.id, s.sessions, session?.id);
      const suggestion = computeExerciseSuggestion(ex, s.sessions, session?.id, language);
      return {
        name: ex.name,
        sets: p.sets,
        target: repTarget(day, ex),
        measure: ex.measureType,
        last_time: last ? { date: last.session.date, sets: compactSets(last.sets, ex) } : null,
        suggested_weight_kg: suggestion.recommendedWeightKg,
      };
    });

    // Próximo ejercicio (o el que está a medias) con lo que hizo la vez pasada, para poder decir
    // "la vez pasada hiciste 3x10 con 40".
    const step = nextStep(s, day, session, language);
    let next_exercise: Record<string, unknown> | null = null;
    if (step) {
      const ex = step.exercise;
      const last = getLastExercisePerformance(ex.id, s.sessions, session?.id);
      const rating = last ? getExerciseRatingInSession(last.session, ex.id) : null;
      next_exercise = {
        name: ex.name,
        sets_left: step.setsLeft,
        sets_planned: step.setsPlanned,
        target: repTarget(day, ex),
        suggested_weight_kg: step.weightKg,
        last_time: last
          ? {
              ...when(last.session.date, language, today),
              day: last.session.routineDayName,
              sets: compactSets(last.sets, ex),
              effort: rating?.effort ?? null,
            }
          : null,
      };
    }

    const logged = (session?.blocks ?? [])
      .filter((b) => b.sets.length > 0)
      .map((b) => ({
        exercises: b.exerciseIds.map((id) => exerciseById(id)?.name ?? id).join(' + '),
        sets: compactSets(b.sets, exerciseById(b.exerciseIds[0])),
        effort: b.effort ?? null,
        enjoyment: b.enjoyment ?? null,
        rated: b.effort != null || Boolean(b.enjoyment),
      }));

    const doneIds = new Set((session?.blocks ?? []).flatMap((b) => (b.sets.length ? b.exerciseIds : [])));
    const pending = (day?.exercises ?? [])
      .filter((p) => !doneIds.has(p.exerciseId))
      .map((p) => exerciseById(p.exerciseId)?.name)
      .filter(Boolean);

    const todayWeight = s.measurements.find((m) => m.date === today)?.weightKg ?? null;
    const protein = s.proteinLogs.find((p) => p.date === today);
    const creatine = (s.creatineLogs ?? []).find((c) => c.date === today);

    return ok({
      today,
      user_name: s.profile.name || null,
      routine: routine?.name ?? null,
      routine_days: routine?.days.map((d) => d.name) ?? [],
      day_for_today: day?.name ?? null,
      sets_format: '3x10@40kg = 3 series de 10 reps con 40 kg',
      next_exercise,
      planned_exercises: planned.filter(Boolean),
      active_session: session
        ? {
            day: session.routineDayName,
            started_at: session.startTime,
            minutes: Math.round((Date.now() - new Date(session.startTime).getTime()) / 60000),
            logged,
            pending_from_plan: pending,
          }
        : null,
      body_weight_today_kg: todayWeight,
      protein_goal_reached_today: protein ? protein.reachedGoal : null,
      creatine_taken_today: creatine ? creatine.taken : null,
      pre_workout: session
        ? { ate_before: session.ateBefore, whey_before: session.wheyTiming ? session.wheyTiming === 'antes' || session.wheyTiming === 'ambos' : null }
        : null,
    });
  };

  const start_session: ClientToolHandler = async (params) => {
    const ateBefore = bool(params.ate_before);
    const wheyBefore = bool(params.whey_before);
    const creatine = bool(params.took_creatine);
    const result = startSessionInternal(text(params.day_name), { ateBefore, wheyBefore });
    if (creatine !== null) getStore().toggleCreatineForDate(getTodayISO(), creatine);
    if (!result.created && (ateBefore !== null || wheyBefore !== null)) {
      const session = currentSession();
      if (session) {
        getStore().updateSessionMeta(session.id, {
          ...(ateBefore !== null ? { ateBefore } : {}),
          ...(wheyBefore !== null ? { wheyTiming: wheyBefore ? 'antes' : 'no' } : {}),
        });
      }
    }
    return ok({
      session_started: result.created,
      already_active: !result.created,
      day: result.dayName,
    });
  };

  const log_sets: ClientToolHandler = async (params) => {
    const name = text(params.exercise_name);
    if (!name) return fail('missing_exercise_name');
    const rawSets = Array.isArray(params.sets) ? params.sets : [];
    if (rawSets.length === 0) return fail('missing_sets', { hint: 'Preguntá cuántas series hizo.' });
    if (rawSets.length > 12) return fail('too_many_sets');

    const match = resolveExercise(name);
    if (match.status !== 'match' || !match.exercise) {
      return fail(match.status === 'ambiguous' ? 'ambiguous_exercise' : 'exercise_not_found', {
        candidates: match.candidates.map((e) => e.name),
        hint:
          match.candidates.length > 0
            ? 'Preguntale cuál de estos fue.'
            : 'No está en su catálogo: pedile que lo diga de otra forma o que lo agregue en la pantalla Ejercicios.',
      });
    }
    const exercise = match.exercise;
    const isTime = exercise.measureType === 'time';

    const sets: LoggedSet[] = [];
    const missing = new Set<string>();
    for (const raw of rawSets) {
      const r = (raw ?? {}) as Record<string, unknown>;
      let weight = num(r.weight_kg);
      let reps = num(r.reps);
      let duration = num(r.duration_sec);
      if (weight !== null && (weight < 0 || weight > 600)) return fail('weight_out_of_range');
      if (reps !== null && (reps < 0 || reps > 200)) return fail('reps_out_of_range');
      if (duration !== null && (duration < 0 || duration > 3600)) return fail('duration_out_of_range');
      if (weight !== null) weight = Math.round(weight * 4) / 4;
      if (reps !== null) reps = Math.round(reps);
      if (duration !== null) duration = Math.round(duration);
      if (isTime) {
        if (duration === null && reps !== null) duration = reps; // "30 de plancha" → segundos
        reps = null;
      } else {
        duration = null;
      }
      const lacksMetric = isTime ? duration === null : reps === null;
      const lacksWeight = !isTime && weight === null && exercise.equipment !== 'peso_corporal';
      if (lacksMetric) missing.add(isTime ? 'duration_sec' : 'reps');
      if (lacksWeight) missing.add('weight_kg');
      sets.push({
        id: uid('set'),
        exerciseId: exercise.id,
        setNumber: 0,
        weightKg: weight ?? (exercise.equipment === 'peso_corporal' && !isTime ? 0 : null),
        reps,
        durationSec: duration,
        rir: null,
        fatigue: null,
        note: text(params.note) || undefined,
        timestamp: new Date().toISOString(),
        toConfirm: lacksMetric || lacksWeight,
        toConfirmReason:
          lacksMetric || lacksWeight
            ? language === 'es'
              ? 'Cargado por voz con datos incompletos'
              : 'Logged by voice with missing data'
            : undefined,
      });
    }

    const store = getStore();
    const { sessionId, created } = startSessionInternal('');

    // Si el último bloque de la sesión es de este mismo ejercicio, sumamos ahí; si no, bloque nuevo.
    const session = state().sessions.find((s) => s.id === sessionId);
    const storeBlocks = session?.blocks ?? [];
    const lastStoreBlock = storeBlocks[storeBlocks.length - 1];
    const remembered = memory.blocks.get(exercise.id);
    let blockId: string;
    let already = 0;
    // Un bloque recordado que ya no está en la sesión (se borró a mano) no recibe series nuevas.
    const pendingBlock = remembered && memory.createdBlocks.get(remembered.blockId);
    const stillThere =
      remembered &&
      (storeBlocks.some((b) => b.id === remembered.blockId) ||
        (pendingBlock && Date.now() - new Date(pendingBlock.startedAt).getTime() < 3000));
    if (
      remembered &&
      stillThere &&
      remembered.sessionId === sessionId &&
      memory.lastBlock?.blockId === remembered.blockId
    ) {
      blockId = remembered.blockId;
      already = remembered.setsCount;
    } else if (
      lastStoreBlock &&
      lastStoreBlock.mode === 'individual' &&
      lastStoreBlock.exerciseIds.length === 1 &&
      lastStoreBlock.exerciseIds[0] === exercise.id &&
      (!memory.lastBlock || memory.lastBlock.blockId === lastStoreBlock.id)
    ) {
      blockId = lastStoreBlock.id;
      already = lastStoreBlock.sets.length;
    } else {
      blockId = uid('blk');
      const pendingCreated = [...memory.createdBlocks.values()].filter(
        (b) => !storeBlocks.some((sb) => sb.id === b.id)
      ).length;
      const block: SessionBlock = {
        id: blockId,
        order: storeBlocks.length + pendingCreated + 1,
        mode: 'individual',
        exerciseIds: [exercise.id],
        sets: [],
        startedAt: new Date().toISOString(),
      };
      store.addBlockToSession(sessionId, block);
      memory.createdBlocks.set(blockId, block);
    }

    sets.forEach((set, i) => {
      set.setNumber = already + i + 1;
      store.appendSetToBlock(sessionId, blockId, set, i === sets.length - 1);
    });
    memory.blocks.set(exercise.id, { sessionId, blockId, setsCount: already + sets.length });
    memory.lastBlock = { sessionId, blockId, exerciseId: exercise.id };

    const summary = formatSets(sets, exercise);
    store.appendChatMessage(sessionId, {
      sender: 'user',
      text: `${exercise.name}: ${summary}`,
      detail: text(params.note) || undefined,
      badge: language === 'es' ? 'Por voz' : 'By voice',
      badgeTone: missing.size > 0 ? 'warning' : 'info',
    });

    return ok({
      saved: true,
      session_started_now: created,
      exercise: exercise.name,
      sets_saved: sets.length,
      total_sets_in_block: already + sets.length,
      summary,
      missing_fields: [...missing],
      hint:
        missing.size > 0
          ? 'Se guardó marcado "a confirmar". Preguntá el dato que falta y, si lo dice, completalo con edit_set.'
          : 'Confirmá en una frase y preguntá cómo lo sintió (1 a 10) y si le gustó.',
    });
  };

  const rate_exercise: ClientToolHandler = async (params) => {
    const sessionId = currentSessionId() ?? memory.lastBlock?.sessionId ?? null;
    if (!sessionId) return fail('no_active_session');

    let exerciseId: string | null = null;
    const name = text(params.exercise_name);
    if (name) {
      const match = resolveExercise(name);
      if (match.status !== 'match' || !match.exercise) {
        return fail('ambiguous_exercise', { candidates: match.candidates.map((e) => e.name) });
      }
      exerciseId = match.exercise.id;
    }
    const target = findBlock(sessionId, exerciseId);
    if (!target) return fail('exercise_not_logged_yet', { hint: 'Primero hay que cargar las series.' });

    const effortRaw = num(params.effort);
    const effort = effortRaw === null ? null : Math.min(10, Math.max(1, Math.round(effortRaw)));
    const enjoymentMap: Record<string, Enjoyment> = {
      yes: 'liked',
      si: 'liked',
      meh: 'neutral',
      neutral: 'neutral',
      no: 'disliked',
    };
    const enjoyment = enjoymentMap[text(params.enjoyment).toLowerCase()] ?? null;
    if (effort === null && enjoyment === null) return fail('missing_rating');

    getStore().rateBlock(sessionId, target.blockId, {
      effort: effort ?? target.block?.effort ?? null,
      enjoyment: enjoyment ?? target.block?.enjoyment ?? null,
    });
    return ok({
      saved: true,
      exercise: exerciseById(target.exerciseId)?.name ?? null,
      effort,
      enjoyment,
    });
  };

  const undo_last_set: ClientToolHandler = async () => {
    const sessionId = currentSessionId();
    if (!sessionId) return fail('no_active_session');
    const session = state().sessions.find((s) => s.id === sessionId);
    const block = [...(session?.blocks ?? [])].reverse().find((b) => b.sets.length > 0);
    if (!block) return fail('nothing_to_undo');
    const set = block.sets[block.sets.length - 1];
    const ex = exerciseById(set.exerciseId);
    const store = getStore();
    store.removeLastSetFromBlock(sessionId, block.id);
    if (block.sets.length === 1) {
      store.removeBlockFromSession(sessionId, block.id);
      memory.blocks.delete(set.exerciseId);
      memory.createdBlocks.delete(block.id);
      if (memory.lastBlock?.blockId === block.id) memory.lastBlock = null;
    } else {
      const remembered = memory.blocks.get(set.exerciseId);
      if (remembered?.blockId === block.id) remembered.setsCount = block.sets.length - 1;
    }
    return ok({ removed: { exercise: ex?.name ?? null, set: formatSets([set], ex) } });
  };

  /** Corrige o borra series ya cargadas, de la sesión en curso o de una anterior. */
  const edit_set: ClientToolHandler = async (params) => {
    const s = state();
    const name = text(params.exercise_name);
    const date = text(params.session_date);
    const setsIn = (session: Session) => session.blocks.flatMap((b) => b.sets);

    // Sesión: la de la fecha pedida, la que está en curso o la última con series.
    const active = currentSession();
    let candidates = date
      ? s.sessions.filter((x) => x.date === date)
      : active
        ? [active]
        : [...s.sessions].sort((a, b) => b.startTime.localeCompare(a.startTime));
    candidates = candidates.filter((x) => setsIn(x).length > 0);
    if (!date && !name) candidates = candidates.slice(0, 1);
    if (candidates.length === 0) {
      return fail(date ? 'no_session_on_that_date' : 'nothing_logged', {
        hint: 'Con get_recent_sessions podés ver las fechas.',
      });
    }

    // Ejercicio: se busca entre los que se hicieron en esas sesiones, no en todo el catálogo.
    let exercise: Exercise | undefined;
    if (name) {
      const doneIds = new Set(candidates.flatMap((x) => setsIn(x).map((st) => st.exerciseId)));
      const done = s.exercises.filter((e) => doneIds.has(e.id));
      const match = matchExercise(name, done, []);
      if (match.status !== 'match' || !match.exercise) {
        return fail(match.status === 'ambiguous' ? 'ambiguous_exercise' : 'exercise_not_logged', {
          candidates: match.candidates.map((e) => e.name),
          logged: done.slice(0, 12).map((e) => e.name),
        });
      }
      exercise = match.exercise;
    }
    const session = candidates.find((x) => !exercise || setsIn(x).some((st) => st.exerciseId === exercise!.id))!;
    const all = setsIn(session);
    if (!exercise) {
      const last = [...all].sort((a, b) => a.timestamp.localeCompare(b.timestamp))[all.length - 1];
      exercise = exerciseById(last.exerciseId);
      if (!exercise) return fail('exercise_not_logged');
    }
    const ex = exercise;
    const sets = all.filter((st) => st.exerciseId === ex.id);

    // Serie: la que nombró, todas, o la última.
    const setNumber = num(params.set_number);
    const everySet = bool(params.all_sets) === true;
    if (!everySet && setNumber !== null && !sets[Math.round(setNumber) - 1]) {
      return fail('set_number_out_of_range', { exercise: ex.name, sets: formatSets(sets, ex) });
    }
    const targets = everySet
      ? sets
      : [setNumber !== null ? sets[Math.round(setNumber) - 1] : sets[sets.length - 1]];
    const before = formatSets(targets, ex);
    const store = getStore();
    const info = { exercise: ex.name, session_date: session.date, session_day: session.routineDayName };

    if (bool(params.delete) === true) {
      targets.forEach((st) => store.removeLoggedSet(session.id, st.id));
      const remembered = memory.blocks.get(ex.id);
      if (remembered && remembered.sessionId === session.id) {
        const inBlock = session.blocks.find((b) => b.id === remembered.blockId)?.sets ?? [];
        remembered.setsCount = inBlock.filter((st) => !targets.includes(st)).length;
      }
      return ok({ ...info, deleted: before, sets_left: formatSets(sets.filter((st) => !targets.includes(st)), ex) });
    }

    const isTime = ex.measureType === 'time';
    const weight = num(params.weight_kg);
    const amount = isTime ? num(params.duration_sec) ?? num(params.reps) : num(params.reps);
    if (weight === null && amount === null) {
      return fail('missing_new_value', { ...info, sets: formatSets(sets, ex), hint: 'Preguntá cuál es el dato correcto.' });
    }
    if (weight !== null && (weight < 0 || weight > 600)) return fail('weight_out_of_range');
    if (amount !== null && (amount < 0 || amount > (isTime ? 3600 : 200))) {
      return fail(isTime ? 'duration_out_of_range' : 'reps_out_of_range');
    }
    const fixed = targets.map((st): LoggedSet => {
      const next = {
        ...st,
        ...(weight !== null ? { weightKg: Math.round(weight * 4) / 4 } : {}),
        ...(amount !== null ? (isTime ? { durationSec: Math.round(amount) } : { reps: Math.round(amount) }) : {}),
      };
      const incomplete =
        (isTime ? next.durationSec : next.reps) === null ||
        (!isTime && next.weightKg === null && ex.equipment !== 'peso_corporal');
      return { ...next, toConfirm: incomplete, toConfirmReason: incomplete ? st.toConfirmReason : undefined };
    });
    fixed.forEach((st) => store.updateLoggedSet(session.id, st.id, st));
    return ok({
      ...info,
      before,
      after: formatSets(fixed, ex),
      all_sets_now: formatSets(sets.map((st) => fixed.find((f) => f.id === st.id) ?? st), ex),
    });
  };

  const finish_session: ClientToolHandler = async (params) => {
    const session = currentSession();
    if (!session) return fail('no_active_session');
    const exhaustionRaw = num(params.exhaustion);
    getStore().finishSession(session.id, {
      exhaustion:
        exhaustionRaw === null ? session.exhaustion : Math.min(10, Math.max(1, Math.round(exhaustionRaw))),
      sleepQuality: session.sleepQuality,
      ateBefore: session.ateBefore,
      wheyTiming: session.wheyTiming,
      notes: text(params.notes) || undefined,
    });
    const sets = session.blocks.reduce((n, b) => n + b.sets.length, 0);
    memory.sessionId = null;
    memory.blocks.clear();
    memory.createdBlocks.clear();
    memory.lastBlock = null;
    return ok({
      finished: true,
      day: session.routineDayName,
      exercises: session.blocks.filter((b) => b.sets.length > 0).length,
      sets,
      minutes: Math.max(1, Math.round((Date.now() - new Date(session.startTime).getTime()) / 60000)),
    });
  };

  const log_body_weight: ClientToolHandler = async (params) => {
    const weight = num(params.weight_kg);
    if (weight === null || weight < 25 || weight > 350) return fail('invalid_weight');
    const rounded = Math.round(weight * 10) / 10;
    getStore().logBodyWeight(rounded);
    return ok({ saved: true, weight_kg: rounded, date: getTodayISO() });
  };

  const log_protein: ClientToolHandler = async (params) => {
    const reached = params.reached_goal;
    const value = reached === true || reached === 'true';
    if (reached !== true && reached !== false && reached !== 'true' && reached !== 'false') {
      return fail('missing_reached_goal');
    }
    getStore().toggleProteinForDate(getTodayISO(), value);
    return ok({ saved: true, reached_goal: value });
  };

  const log_creatine: ClientToolHandler = async (params) => {
    const taken = bool(params.taken);
    if (taken === null) return fail('missing_taken');
    getStore().toggleCreatineForDate(getTodayISO(), taken);
    return ok({ saved: true, taken });
  };

  // ---- Historial (solo lectura) ------------------------------------------------------------
  const get_exercise_history: ClientToolHandler = async (params) => {
    const query = text(params.exercise) || text(params.exercise_name);
    return JSON.stringify(
      exerciseHistory(state(), query, {
        limit: params.limit,
        excludeSessionId: currentSessionId(),
        preferredIds: preferredIds(),
        language,
      })
    );
  };

  const get_recent_sessions: ClientToolHandler = async (params) =>
    JSON.stringify(
      recentSessions(state(), {
        limit: params.limit,
        routineDay: text(params.routine_day),
        excludeSessionId: currentSessionId(),
        language,
      })
    );

  const get_progress_summary: ClientToolHandler = async () => JSON.stringify(progressSummary(state(), language));

  const tools: Record<string, ClientToolHandler> = {
    get_today_context,
    get_exercise_history,
    get_recent_sessions,
    get_progress_summary,
    start_session,
    log_sets,
    rate_exercise,
    undo_last_set,
    edit_set,
    finish_session,
    log_body_weight,
    log_protein,
    log_creatine,
  };

  // Un error inesperado no corta la conversación: se lo contamos al modelo.
  return Object.fromEntries(
    Object.entries(tools).map(([name, fn]) => [
      name,
      async (params: Record<string, unknown>) => {
        try {
          return await fn(params ?? {});
        } catch (err) {
          console.error(`[voz] herramienta ${name} falló`, err);
          return fail('internal_error');
        }
      },
    ])
  );
}
