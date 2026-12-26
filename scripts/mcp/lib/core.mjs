// Lógica pura del servidor MCP de Gymcito: sin red ni disco, para poder probarla con datos falsos.
//
// Arma sesiones y mediciones con la MISMA forma que guarda la app (src/types/gym.ts y
// src/store/useGymStore.ts) y aplica una versión mínima de `normalizeState`. Es JS plano a
// propósito (sin paso de build), así que lo que necesita de src/ está portado acá:
//   - matchExercise / normalizeText  ← src/voice/matchExercise.ts (sin los apodos, los nombres en
//     inglés ni el desempate por plan de la app: acá, ante la duda, se devuelven candidatos)
//   - uid / getTodayISO              ← src/utils/calculations.ts
//   - normalizeState (parte mínima)  ← src/store/useGymStore.ts
// Si cambian esos archivos, revisá que esto siga igual.

// ---------------------------------------------------------------------------------------------
// Utilidades portadas de src/utils/calculations.ts
// ---------------------------------------------------------------------------------------------

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ---------------------------------------------------------------------------------------------
// Búsqueda de ejercicios, portada de src/voice/matchExercise.ts
// ---------------------------------------------------------------------------------------------

const STOPWORDS = new Set([
  'de', 'del', 'con', 'en', 'la', 'el', 'los', 'las', 'a', 'al', 'y', 'o', 'un', 'una', 'para',
  'por', 'the', 'with', 'on', 'of', 'ejercicio', 'hice', 'hago',
]);

const SYNONYMS = {
  pectoral: 'pecho',
  pectorales: 'pecho',
  pec: 'mariposa',
  hombro: 'hombros',
  lateral: 'laterales',
  laterales: 'laterales',
  vuelo: 'vuelos',
  biceps: 'curl',
  triceps: 'frances',
  cuadriceps: 'cuadriceps',
  cuadri: 'cuadriceps',
  isquio: 'isquios',
  isquiotibiales: 'isquios',
  gemelos: 'pantorrillas',
  gemelo: 'pantorrillas',
  pantorrilla: 'pantorrillas',
  abdominal: 'abdominales',
  abs: 'abdominales',
  jalon: 'jalon',
  polea: 'polea',
  mancuerna: 'mancuernas',
  dominada: 'dominadas',
  sentadillas: 'sentadilla',
  prensa: 'prensa',
  hip: 'hip',
  thrust: 'thrust',
  muerto: 'muerto',
};

export function normalizeText(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stem(word) {
  const w = Object.prototype.hasOwnProperty.call(SYNONYMS, word) ? SYNONYMS[word] : word;
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s')) return w.slice(0, -1);
  return w;
}

function tokens(text) {
  return normalizeText(text)
    .split(' ')
    .filter((w) => w && !STOPWORDS.has(w))
    .map(stem);
}

/** Igual que matchExercise de la app: { status: 'match'|'ambiguous'|'not_found', exercise?, candidates }. */
export function matchExercise(query, exercises, preferredIds = []) {
  const q = normalizeText(query);
  if (!q) return { status: 'not_found', candidates: [] };

  const exact = exercises.find((e) => normalizeText(e.name) === q);
  if (exact) return { status: 'match', exercise: exact, candidates: [exact] };

  const qTokens = tokens(query);
  const preferred = new Set(preferredIds);

  const scored = exercises
    .map((exercise) => {
      const name = normalizeText(exercise.name);
      const nTokens = tokens(exercise.name);
      let score;
      if (qTokens.length === 0 || nTokens.length === 0) {
        score = 0;
      } else {
        const nSet = new Set(nTokens);
        const qSet = new Set(qTokens);
        const hitQ = qTokens.filter((t) => nSet.has(t)).length / qTokens.length;
        const hitN = nTokens.filter((t) => qSet.has(t)).length / nTokens.length;
        score = 0.7 * hitQ + 0.3 * hitN;
      }
      if (name.includes(q) || (q.length >= 6 && q.includes(name))) score = Math.max(score, 0.85);
      if (score > 0 && preferred.has(exercise.id)) score += 0.08;
      return { exercise, score };
    })
    .filter((s) => s.score >= 0.34)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return { status: 'not_found', candidates: [] };

  const [best, second] = scored;
  const candidates = scored.slice(0, 4).map((s) => s.exercise);
  if (best.score >= 0.6 && (!second || best.score - second.score >= 0.12)) {
    return { status: 'match', exercise: best.exercise, candidates };
  }
  if (scored.length === 1 && best.score >= 0.5) {
    return { status: 'match', exercise: best.exercise, candidates };
  }
  return { status: 'ambiguous', candidates };
}

// ---------------------------------------------------------------------------------------------
// Normalización mínima, portada de normalizeState (src/store/useGymStore.ts)
// ---------------------------------------------------------------------------------------------

/**
 * Devuelve el estado con las mismas garantías que normalizeState de la app, o null si no tiene
 * la forma mínima. A diferencia de la app, conserva las claves desconocidas del nivel superior
 * (por ejemplo campos nuevos que agregue la app) para no borrarlas al escribir.
 */
export function normalizeState(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const parsed = input;
  if (!Array.isArray(parsed.exercises) || !Array.isArray(parsed.routines)) return null;
  if (parsed.exercises.length === 0 || parsed.routines.length === 0) return null;

  const sessions = (Array.isArray(parsed.sessions) ? parsed.sessions : [])
    .filter((s) => s && typeof s === 'object' && typeof s.id === 'string')
    .map((s) => ({
      ...s,
      blocks: (Array.isArray(s.blocks) ? s.blocks : []).map((b) => ({
        ...b,
        exerciseIds: Array.isArray(b.exerciseIds) ? b.exerciseIds : [],
        sets: Array.isArray(b.sets) ? b.sets : [],
      })),
      chatLog: Array.isArray(s.chatLog) ? s.chatLog : [],
    }));

  const routines = parsed.routines.map((r) => ({
    ...r,
    days: (Array.isArray(r.days) ? r.days : []).map((d) => ({
      ...d,
      exercises: Array.isArray(d.exercises) ? d.exercises : [],
    })),
  }));

  const activeRoutineId = routines.some((r) => r.id === parsed.activeRoutineId)
    ? parsed.activeRoutineId
    : routines[0].id;

  const activeSessionId =
    typeof parsed.activeSessionId === 'string' &&
    sessions.some((s) => s.id === parsed.activeSessionId)
      ? parsed.activeSessionId
      : null;

  return {
    ...parsed,
    version: typeof parsed.version === 'number' ? parsed.version : 2,
    profile: parsed.profile && typeof parsed.profile === 'object' ? parsed.profile : {},
    exercises: parsed.exercises,
    routines,
    activeRoutineId,
    sessions,
    activeSessionId,
    measurements: (Array.isArray(parsed.measurements) ? parsed.measurements : []).map((m) => ({
      ...m,
      conditions: m.conditions ?? {
        fasting: false,
        morning: false,
        afterBathroom: false,
        noWorkout: false,
      },
    })),
    proteinLogs: Array.isArray(parsed.proteinLogs) ? parsed.proteinLogs : [],
    creatineLogs: Array.isArray(parsed.creatineLogs) ? parsed.creatineLogs : [],
  };
}

// ---------------------------------------------------------------------------------------------
// Errores de entrada (se devuelven al modelo como texto claro, no como excepción del servidor)
// ---------------------------------------------------------------------------------------------

export class ToolInputError extends Error {
  constructor(message, details) {
    super(message);
    this.name = 'ToolInputError';
    this.details = details;
  }
}

const MUSCLES = [
  'pecho', 'espalda', 'hombros', 'biceps', 'triceps', 'antebrazo', 'cuadriceps', 'isquios',
  'gluteos', 'pantorrillas', 'aductores', 'abductores', 'core',
];
const UPPER = new Set(['pecho', 'espalda', 'hombros', 'biceps', 'triceps', 'antebrazo']);
const LOWER = new Set(['cuadriceps', 'isquios', 'gluteos', 'pantorrillas', 'aductores', 'abductores']);
const EQUIPMENT = ['maquina', 'mancuernas', 'barra', 'polea', 'peso_corporal', 'smith', 'banco'];
const MEASURE_TYPES = ['reps', 'reps_per_side', 'time'];
const RIR_OPTIONS = ['3+', '2', '1', '0', 'fail'];
const FATIGUE = ['none', 'strength', 'breath', 'burn', 'pain'];
const ENJOYMENT = ['liked', 'neutral', 'disliked'];
const WHEY = ['antes', 'despues', 'ambos', 'no'];
const PERIMETERS = [
  'brazoRelajado', 'brazoTension', 'cintura', 'cadera', 'musloMaximo', 'musloMedio', 'pantorrilla',
];

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

function optNumber(value, label, min, max) {
  if (value === undefined || value === null || value === '') return null;
  const n = typeof value === 'string' ? Number(value.replace(',', '.')) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new ToolInputError(`${label}: no es un número.`);
  if (n < min || n > max) throw new ToolInputError(`${label}: ${n} fuera de rango (${min}–${max}).`);
  return n;
}

function optString(value) {
  if (typeof value !== 'string') return undefined;
  const t = value.trim();
  return t ? t : undefined;
}

function optEnum(value, allowed, label) {
  if (value === undefined || value === null) return null;
  if (!allowed.includes(value)) {
    throw new ToolInputError(`${label}: "${value}" no es válido. Opciones: ${allowed.join(', ')}.`);
  }
  return value;
}

/** RIR de la app ('3+','2','1','0','fail'); acepta también números (3 o más → '3+'). */
function parseRir(value, label) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) throw new ToolInputError(`${label}: RIR inválido.`);
    if (value >= 3) return '3+';
    return String(Math.round(value));
  }
  const v = String(value).trim().toLowerCase();
  if (v === 'fallo' || v === 'failure') return 'fail';
  if (/^\d+$/.test(v) && Number(v) >= 3) return '3+';
  return optEnum(v, RIR_OPTIONS, label);
}

// ---------------------------------------------------------------------------------------------
// Rutinas y catálogo
// ---------------------------------------------------------------------------------------------

/** Todos los días de todas las rutinas, con la rutina activa primero. */
function allDays(state) {
  const routines = [...state.routines].sort(
    (a, b) => Number(b.id === state.activeRoutineId) - Number(a.id === state.activeRoutineId)
  );
  return routines.flatMap((routine) => routine.days.map((day) => ({ routine, day })));
}

/**
 * Busca el día de rutina por nombre (sin tildes ni mayúsculas). Prefiere la rutina activa.
 * Devuelve { status: 'match', routine, day } | { status: 'ambiguous'|'not_found', candidates }.
 */
export function matchRoutineDay(state, name) {
  const q = normalizeText(name);
  if (!q) return { status: 'not_found', candidates: [] };
  const days = allDays(state);
  const activeFirst = (list) => {
    const inActive = list.filter((x) => x.routine.id === state.activeRoutineId);
    return inActive.length > 0 ? inActive : list;
  };
  const exact = activeFirst(days.filter((x) => normalizeText(x.day.name) === q));
  if (exact.length === 1) return { status: 'match', ...exact[0] };
  const loose = activeFirst(
    days.filter((x) => {
      const n = normalizeText(x.day.name);
      return n.includes(q) || q.includes(n);
    })
  );
  if (exact.length === 0 && loose.length === 1) return { status: 'match', ...loose[0] };
  const candidates = (exact.length > 0 ? exact : loose).map((x) => `${x.day.name} (${x.routine.name})`);
  return { status: candidates.length > 0 ? 'ambiguous' : 'not_found', candidates };
}

function inferSplitGroup(exercises) {
  const muscles = exercises.map((e) => e.primaryMuscle);
  if (muscles.length > 0 && muscles.every((m) => UPPER.has(m))) return 'upper';
  if (muscles.length > 0 && muscles.every((m) => LOWER.has(m))) return 'lower';
  return 'full';
}

// ---------------------------------------------------------------------------------------------
// Sesiones
// ---------------------------------------------------------------------------------------------

/** Hora local del día (la de la máquina que corre el MCP) pasada a ISO, como hace la app. */
function localIso(date, time) {
  return new Date(`${date}T${time}:00`).toISOString();
}

function addMinutes(iso, minutes) {
  return new Date(new Date(iso).getTime() + Math.round(minutes * 60000)).toISOString();
}

/**
 * Resuelve el ejercicio de una entrada. Devuelve { exercise, created } o tira ToolInputError
 * con candidatos. Si allowNewExercise es true y no hay nada parecido, crea uno nuevo con los
 * mismos valores por defecto que la pantalla Ejercicios.
 */
function resolveExercise(entry, catalog, preferredIds, allowNewExercise, label) {
  if (entry.exerciseId) {
    const byId = catalog.find((e) => e.id === entry.exerciseId);
    if (!byId) throw new ToolInputError(`${label}: no existe un ejercicio con id "${entry.exerciseId}".`);
    return { exercise: byId, created: false };
  }
  const name = optString(entry.name);
  if (!name) throw new ToolInputError(`${label}: falta el nombre del ejercicio.`);
  const forceNew = entry.isNew === true && allowNewExercise;
  const match = matchExercise(name, catalog, preferredIds);
  const exactName = match.status === 'match' && normalizeText(match.exercise.name) === normalizeText(name);
  if (match.status === 'match' && (!forceNew || exactName)) return { exercise: match.exercise, created: false };
  const candidates = match.candidates.map((e) => ({ id: e.id, name: e.name }));
  if (match.status === 'ambiguous' && !forceNew) {
    throw new ToolInputError(
      `${label}: "${name}" es ambiguo. Pasá el nombre exacto o exerciseId de uno de estos; ` +
        'si es un ejercicio distinto, marcá isNew: true en esa entrada y allowNewExercise: true.',
      { candidates }
    );
  }
  if (!allowNewExercise && match.status === 'not_found') {
    throw new ToolInputError(
      `${label}: "${name}" no está en el catálogo. Usá list_exercises para ver los nombres, ` +
        'o repetí con allowNewExercise: true para crearlo.',
      { candidates }
    );
  }
  const measureType = optEnum(entry.measureType, MEASURE_TYPES, `${label}.measureType`) ?? 'reps';
  const exercise = {
    id: uid('ex'),
    name,
    primaryMuscle: optEnum(entry.primaryMuscle, MUSCLES, `${label}.primaryMuscle`) ?? 'core',
    secondaryMuscles: [],
    equipment: optEnum(entry.equipment, EQUIPMENT, `${label}.equipment`) ?? 'maquina',
    measureType,
    replacementIds: [],
    defaultRestSec: 90,
    defaultRepMin: measureType === 'time' ? undefined : 8,
    defaultRepMax: measureType === 'time' ? undefined : 12,
    defaultTimeSec: measureType === 'time' ? 30 : undefined,
  };
  for (const k of Object.keys(exercise)) if (exercise[k] === undefined) delete exercise[k];
  return { exercise, created: true };
}

const LOAD_REASON = 'Cargado desde Claude con datos incompletos';

/**
 * Convierte la entrada de add_session en una sesión terminada con la forma de la app
 * (la que deja finishSession: endTime y durationMin puestos, bloques sin series vacías).
 * Devuelve { session, newExercises, warnings }. No modifica `state`.
 */
export function buildSession(state, input, { now = new Date(), seedExercises = [] } = {}) {
  const warnings = [];
  if (!input || typeof input !== 'object') throw new ToolInputError('Falta la sesión.');
  const date = input.date ?? getTodayISO(now);
  if (!isDate(date)) throw new ToolInputError(`date: "${date}" no es una fecha YYYY-MM-DD.`);
  const startClock = input.startTime ?? '12:00';
  if (!isTime(startClock)) throw new ToolInputError(`startTime: "${startClock}" no es una hora HH:MM.`);

  // Día de rutina.
  let routine;
  let day;
  const dayName = optString(input.routineDayName);
  if (dayName && !/^(sesion )?libre$|^free( session)?$/.test(normalizeText(dayName))) {
    const m = matchRoutineDay(state, dayName);
    if (m.status === 'match') {
      routine = m.routine;
      day = m.day;
    } else if (m.status === 'ambiguous') {
      throw new ToolInputError(
        `routineDayName: "${dayName}" coincide con varios días. Elegí uno.`,
        { candidates: m.candidates }
      );
    } else {
      warnings.push(`"${dayName}" no coincide con ningún día de rutina: se guarda sin routineDayId.`);
    }
  }

  const exercisesIn = Array.isArray(input.exercises) ? input.exercises : [];
  if (exercisesIn.length === 0) throw new ToolInputError('exercises: tiene que haber al menos un ejercicio.');
  if (exercisesIn.length > 40) throw new ToolInputError('exercises: demasiados ejercicios (máx. 40).');

  // Catálogo = ejercicios de la cuenta + los del JSON del repo que la cuenta no tenga todavía
  // (si se usa uno de esos, se suma a la cuenta con su id original).
  const stateIds = new Set(state.exercises.map((e) => e.id));
  const catalog = [...state.exercises, ...seedExercises.filter((e) => !stateIds.has(e.id))];
  const newExercises = [];
  const preferredIds = day ? day.exercises.map((p) => p.exerciseId) : [];

  const resolved = exercisesIn.map((entry, i) => {
    const label = `exercises[${i}]`;
    if (!entry || typeof entry !== 'object') throw new ToolInputError(`${label}: entrada inválida.`);
    const { exercise, created } = resolveExercise(
      entry,
      catalog,
      preferredIds,
      input.allowNewExercise === true,
      label
    );
    if (created) {
      catalog.push(exercise);
      newExercises.push(exercise);
      warnings.push(`Se crea el ejercicio nuevo "${exercise.name}" (${exercise.id}).`);
    } else if (!stateIds.has(exercise.id) && !newExercises.includes(exercise)) {
      newExercises.push(exercise);
      warnings.push(`"${exercise.name}" se suma a tu catálogo desde el catálogo del repo.`);
    }
    const sets = Array.isArray(entry.sets) ? entry.sets : [];
    if (sets.length === 0) throw new ToolInputError(`${label} (${exercise.name}): no tiene series.`);
    if (sets.length > 20) throw new ToolInputError(`${label} (${exercise.name}): demasiadas series (máx. 20).`);
    return { entry, exercise, sets, label };
  });

  const startTime = localIso(date, startClock);
  // Las series se fechan en orden a partir del inicio (la app guarda la hora real de cada una;
  // acá no la sabemos, así que se reparten 2,5 min por serie para que queden ordenadas).
  const totalSets = resolved.reduce((n, r) => n + r.sets.length, 0);
  const durationMin =
    optNumber(input.durationMin, 'durationMin', 1, 600) ?? Math.max(1, Math.round(totalSets * 2.5));
  if (input.durationMin === undefined || input.durationMin === null) {
    warnings.push(`durationMin no informado: se estima en ${durationMin} min (2,5 min por serie).`);
  }
  const step = durationMin / Math.max(1, totalSets);

  let setIndex = 0;
  const blocks = resolved.map(({ entry, exercise, sets, label }, i) => {
    const isTimeEx = exercise.measureType === 'time';
    const blockStart = addMinutes(startTime, setIndex * step);
    const setEfforts = [];
    const loggedSets = sets.map((raw, j) => {
      const sl = `${label}.sets[${j}]`;
      const r = raw && typeof raw === 'object' ? raw : {};
      let weight = optNumber(r.weightKg, `${sl}.weightKg`, 0, 600);
      let reps = optNumber(r.reps, `${sl}.reps`, 0, 200);
      let duration = optNumber(r.durationSec, `${sl}.durationSec`, 0, 3600);
      if (reps !== null) reps = Math.round(reps);
      if (duration !== null) duration = Math.round(duration);
      if (isTimeEx) {
        if (duration === null && reps !== null) duration = reps; // "30 de plancha" → segundos
        reps = null;
      } else {
        duration = null;
      }
      if (weight === null && exercise.equipment === 'peso_corporal' && !isTimeEx) weight = 0;
      const effort = optNumber(r.effort, `${sl}.effort`, 1, 10);
      if (effort !== null) setEfforts.push(effort);
      const lacksMetric = isTimeEx ? duration === null : reps === null;
      const lacksWeight = !isTimeEx && weight === null;
      setIndex += 1;
      const set = {
        id: uid('set'),
        exerciseId: exercise.id,
        setNumber: j + 1,
        weightKg: weight,
        reps,
        durationSec: duration,
        rir: parseRir(r.rir, `${sl}.rir`),
        fatigue: optEnum(r.fatigue, FATIGUE, `${sl}.fatigue`),
        note: optString(r.notes ?? r.note),
        timestamp: addMinutes(startTime, setIndex * step),
        toConfirm: lacksMetric || lacksWeight,
        toConfirmReason: lacksMetric || lacksWeight ? LOAD_REASON : undefined,
      };
      if (set.note === undefined) delete set.note;
      if (set.toConfirmReason === undefined) delete set.toConfirmReason;
      return set;
    });

    // La app guarda el esfuerzo (1-10) por bloque, no por serie: si solo vino por serie,
    // el bloque se queda con el máximo.
    let effort = optNumber(entry.effort, `${label}.effort`, 1, 10);
    if (effort === null && setEfforts.length > 0) {
      effort = Math.max(...setEfforts);
      if (new Set(setEfforts).size > 1) {
        warnings.push(
          `${exercise.name}: la app guarda un esfuerzo por ejercicio; se usa el máximo de las series (${effort}).`
        );
      }
    }
    if (effort !== null) effort = Math.round(effort);
    const enjoyment = optEnum(entry.enjoyment, ENJOYMENT, `${label}.enjoyment`);

    const block = {
      id: uid('blk'),
      order: i + 1,
      mode: 'individual',
      exerciseIds: [exercise.id],
      sets: loggedSets,
      startedAt: blockStart,
      completedAt: loggedSets[loggedSets.length - 1].timestamp,
    };
    if (effort !== null || enjoyment !== null) {
      block.effort = effort;
      block.enjoyment = enjoyment;
    }
    return block;
  });

  const routineDayName = day?.name ?? dayName ?? 'Sesión libre';
  const session = {
    id: uid('ses'),
    date,
    routineId: routine?.id,
    routineDayId: day?.id,
    routineDayName,
    splitGroup: day?.splitGroup ?? inferSplitGroup(resolved.map((r) => r.exercise)),
    startTime,
    endTime: addMinutes(startTime, durationMin),
    durationMin,
    exhaustion: optNumber(input.exhaustion, 'exhaustion', 1, 10),
    sleepQuality: optNumber(input.sleepQuality, 'sleepQuality', 1, 10),
    ateBefore: typeof input.ateBefore === 'boolean' ? input.ateBefore : null,
    wheyTiming: optEnum(input.wheyTiming, WHEY, 'wheyTiming'),
    notes: optString(input.notes),
    blocks,
    chatLog: [
      {
        id: uid('msg'),
        sender: 'app',
        text: `Sesión ${routineDayName} cargada desde Claude.`,
        detail: `${blocks.length} ejercicios · ${totalSets} series.`,
        timestamp: startTime,
      },
    ],
  };
  for (const k of ['routineId', 'routineDayId', 'notes']) if (session[k] === undefined) delete session[k];
  return { session, newExercises, warnings };
}

/** Clave para detectar duplicados: misma fecha y mismo día de rutina (o mismo nombre si no hay id). */
function sameSlot(a, b) {
  if (a.date !== b.date) return false;
  if (a.routineDayId || b.routineDayId) return a.routineDayId === b.routineDayId;
  return normalizeText(a.routineDayName) === normalizeText(b.routineDayName);
}

/** Inserta respetando el orden de la app (más nueva primero, por startTime). */
function insertSession(sessions, session) {
  const idx = sessions.findIndex((s) => String(s.startTime ?? '') < session.startTime);
  const copy = [...sessions];
  copy.splice(idx < 0 ? copy.length : idx, 0, session);
  return copy;
}

/**
 * Agrega una o varias sesiones al estado. Tira ToolInputError si alguna es duplicada y no
 * vino replace: true. Devuelve { state, added, replaced, newExercises, warnings }.
 */
export function applySessions(state, inputs, opts = {}) {
  let next = { ...state, sessions: [...state.sessions], exercises: [...state.exercises] };
  const added = [];
  const replaced = [];
  const newExercises = [];
  const warnings = [];
  inputs.forEach((input, i) => {
    const prefix = inputs.length > 1 ? `sessions[${i}] ` : '';
    let built;
    try {
      built = buildSession(next, input, opts);
    } catch (err) {
      if (err instanceof ToolInputError) throw new ToolInputError(prefix + err.message, err.details);
      throw err;
    }
    const { session } = built;
    const dupes = next.sessions.filter((s) => s.id !== state.activeSessionId && sameSlot(s, session));
    if (state.activeSessionId) {
      const active = next.sessions.find((s) => s.id === state.activeSessionId);
      if (active && sameSlot(active, session)) {
        throw new ToolInputError(
          `${prefix}hay una sesión en curso en la app para ${session.date} (${session.routineDayName}). ` +
            'Terminala o descartala en la app antes de cargarla desde acá.'
        );
      }
    }
    if (dupes.length > 0 && input.replace !== true) {
      throw new ToolInputError(
        `${prefix}ya hay una sesión ${session.routineDayName} el ${session.date}. ` +
          'Repetí con replace: true para reemplazarla.',
        { existing: dupes.map((s) => summarizeSession(s, next.exercises)) }
      );
    }
    const dupeIds = new Set(dupes.map((s) => s.id));
    next.sessions = insertSession(
      next.sessions.filter((s) => !dupeIds.has(s.id)),
      session
    );
    next.exercises = [...next.exercises, ...built.newExercises];
    added.push(session);
    replaced.push(...dupes.map((s) => s.id));
    newExercises.push(...built.newExercises);
    warnings.push(...built.warnings.map((w) => prefix + w));
  });
  return { state: next, added, replaced, newExercises, warnings };
}

// ---------------------------------------------------------------------------------------------
// Mediciones
// ---------------------------------------------------------------------------------------------

/**
 * Como addMeasurement / logBodyWeight de la app. Si ese día ya hay una medición, la actualiza
 * con los campos informados (como logBodyWeight) en vez de duplicarla, salvo que vengan fotos
 * u otra cosa que no sepamos combinar. Si es la medición más reciente y trae peso, actualiza
 * también profile.weightKg (igual que logBodyWeight).
 */
export function applyMeasurement(state, input, { now = new Date() } = {}) {
  if (!input || typeof input !== 'object') throw new ToolInputError('Falta la medición.');
  const date = input.date ?? getTodayISO(now);
  if (!isDate(date)) throw new ToolInputError(`date: "${date}" no es una fecha YYYY-MM-DD.`);
  const weightKg = optNumber(input.weightKg, 'weightKg', 20, 400);
  const perimeters = {};
  for (const key of PERIMETERS) {
    const v = optNumber(input[key], key, 5, 250);
    if (v !== null) perimeters[key] = v;
  }
  if (weightKg === null && Object.keys(perimeters).length === 0) {
    throw new ToolInputError('Pasá al menos weightKg o un perímetro.');
  }
  const fasting = input.fasting === true;
  const morning = input.morning === true;
  const conditions = {
    fasting,
    morning,
    afterBathroom: input.afterBathroom === true,
    noWorkout: input.noWorkout === true,
    toConfirm: !fasting || !morning,
    contextLabel: fasting && morning ? 'Mañana en ayunas' : 'Sin ayuno / otro horario',
  };
  const notes = optString(input.notes);
  const warnings = [];

  const existing = state.measurements.find((m) => m.date === date);
  let measurements;
  let measurement;
  let mode;
  if (existing) {
    mode = 'updated';
    measurement = {
      ...existing,
      ...(weightKg !== null ? { weightKg } : {}),
      ...perimeters,
      ...(input.fasting !== undefined || input.morning !== undefined ? { conditions } : {}),
      ...(notes ? { notes } : {}),
    };
    measurements = state.measurements.map((m) => (m.id === existing.id ? measurement : m));
    warnings.push(`Ya había una medición el ${date}: se actualizan los campos informados.`);
  } else {
    mode = 'created';
    measurement = {
      id: uid('meas'),
      date,
      weightKg,
      ...perimeters,
      conditions,
      ...(notes ? { notes } : {}),
    };
    measurements = [measurement, ...state.measurements].sort((a, b) => b.date.localeCompare(a.date));
  }

  let profile = state.profile;
  const isLatest = measurements[0]?.id === measurement.id;
  if (weightKg !== null && isLatest) profile = { ...state.profile, weightKg };
  return { state: { ...state, measurements, profile }, measurement, mode, warnings };
}

// ---------------------------------------------------------------------------------------------
// Resúmenes para lectura
// ---------------------------------------------------------------------------------------------

export function summarizeSession(session, exercises) {
  const names = new Map(exercises.map((e) => [e.id, e.name]));
  return {
    id: session.id,
    date: session.date,
    routineDayName: session.routineDayName,
    routineDayId: session.routineDayId ?? null,
    finished: Boolean(session.endTime),
    durationMin: session.durationMin ?? null,
    exercises: (session.blocks ?? []).flatMap((b) =>
      (b.exerciseIds ?? []).map((exId) => ({
        exerciseId: exId,
        name: names.get(exId) ?? exId,
        effort: b.effort ?? null,
        enjoyment: b.enjoyment ?? null,
        sets: (b.sets ?? [])
          .filter((s) => s.exerciseId === exId)
          .map((s) => ({
            setNumber: s.setNumber,
            weightKg: s.weightKg,
            reps: s.reps,
            ...(s.durationSec != null ? { durationSec: s.durationSec } : {}),
            ...(s.rir ? { rir: s.rir } : {}),
            ...(s.toConfirm ? { toConfirm: true } : {}),
          })),
      }))
    ),
  };
}

export function buildSummary(state) {
  const names = new Map(state.exercises.map((e) => [e.id, e.name]));
  const sessions = [...state.sessions].sort((a, b) =>
    String(b.startTime ?? b.date).localeCompare(String(a.startTime ?? a.date))
  );
  return {
    profileName: state.profile?.name || null,
    activeRoutineId: state.activeRoutineId,
    activeSessionId: state.activeSessionId,
    routines: state.routines.map((r) => ({
      id: r.id,
      name: r.name,
      active: r.id === state.activeRoutineId,
      days: r.days.map((d) => ({
        id: d.id,
        name: d.name,
        splitGroup: d.splitGroup,
        exercises: d.exercises.map((p) => ({
          exerciseId: p.exerciseId,
          name: names.get(p.exerciseId) ?? p.exerciseId,
          sets: p.sets,
          repMin: p.repMin,
          repMax: p.repMax,
          targetTimeSec: p.targetTimeSec,
        })),
      })),
    })),
    lastSessions: sessions.slice(0, 10).map((s) => summarizeSession(s, state.exercises)),
    latestMeasurement: state.measurements[0] ?? null,
    counts: {
      sessions: state.sessions.length,
      exercises: state.exercises.length,
      routines: state.routines.length,
      measurements: state.measurements.length,
      proteinLogs: state.proteinLogs.length,
      creatineLogs: (state.creatineLogs ?? []).length,
    },
  };
}

export function listExercises(state, seedExercises = []) {
  const ids = new Set(state.exercises.map((e) => e.id));
  const fmt = (e, source) => ({
    id: e.id,
    name: e.name,
    primaryMuscle: e.primaryMuscle,
    equipment: e.equipment,
    measureType: e.measureType,
    source,
  });
  return [
    ...state.exercises.map((e) => fmt(e, 'cuenta')),
    // Los del JSON del repo que la cuenta todavía no tiene: se suman si se usan.
    ...seedExercises.filter((e) => !ids.has(e.id)).map((e) => fmt(e, 'catalogo_repo')),
  ];
}

// ---------------------------------------------------------------------------------------------
// Diff JSON (para dryRun)
// ---------------------------------------------------------------------------------------------

const hasIds = (arr) =>
  arr.length > 0 && arr.every((x) => x && typeof x === 'object' && typeof x.id === 'string');

/**
 * Diferencias entre dos JSON como operaciones { op: add|remove|replace, path, value? }.
 * En arrays de objetos con id, el path usa [id=...] en vez del índice.
 */
export function jsonDiff(before, after, path = '') {
  if (before === after) return [];
  const bothArrays = Array.isArray(before) && Array.isArray(after);
  const bothObjects =
    before && after && typeof before === 'object' && typeof after === 'object' &&
    !Array.isArray(before) && !Array.isArray(after);
  if (bothArrays) {
    if (hasIds(before) || hasIds(after)) {
      if ((before.length === 0 || hasIds(before)) && (after.length === 0 || hasIds(after))) {
        const ops = [];
        const bMap = new Map(before.map((x) => [x.id, x]));
        const aMap = new Map(after.map((x) => [x.id, x]));
        for (const [id, x] of bMap) if (!aMap.has(id)) ops.push({ op: 'remove', path: `${path}[id=${id}]`, value: x });
        for (const [id, x] of aMap) {
          if (!bMap.has(id)) ops.push({ op: 'add', path: `${path}[id=${id}]`, value: x });
          else ops.push(...jsonDiff(bMap.get(id), x, `${path}[id=${id}]`));
        }
        return ops;
      }
    }
    const ops = [];
    const n = Math.max(before.length, after.length);
    for (let i = 0; i < n; i++) {
      if (i >= after.length) ops.push({ op: 'remove', path: `${path}/${i}`, value: before[i] });
      else if (i >= before.length) ops.push({ op: 'add', path: `${path}/${i}`, value: after[i] });
      else ops.push(...jsonDiff(before[i], after[i], `${path}/${i}`));
    }
    return ops;
  }
  if (bothObjects) {
    const ops = [];
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const k of keys) {
      const p = `${path}/${k}`;
      if (!(k in after) || after[k] === undefined) {
        if (k in before && before[k] !== undefined) ops.push({ op: 'remove', path: p, value: before[k] });
      } else if (!(k in before) || before[k] === undefined) {
        ops.push({ op: 'add', path: p, value: after[k] });
      } else {
        ops.push(...jsonDiff(before[k], after[k], p));
      }
    }
    return ops;
  }
  if (JSON.stringify(before) === JSON.stringify(after)) return [];
  return [{ op: 'replace', path: path || '/', from: before, value: after }];
}
