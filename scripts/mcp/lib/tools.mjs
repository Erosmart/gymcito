// Herramientas MCP de Gymcito: definiciones (JSON Schema) y manejadores.
// No sabe nada de Amplify: recibe `db` (ver amplify-db.mjs) para poder probarse con un doble.
import {
  ToolInputError,
  applyMeasurement,
  applySessions,
  buildSummary,
  jsonDiff,
  listExercises,
  normalizeState,
  normalizeText,
} from './core.mjs';

export const NO_ROW_MESSAGE =
  'Tu cuenta todavía no tiene datos en la nube: abrí la app y entrá una vez con tu cuenta, ' +
  'y después volvé a intentar.';

const MAX_RETRIES = 3;

// ---------------------------------------------------------------------------------------------
// Esquemas de entrada
// ---------------------------------------------------------------------------------------------

const setSchema = {
  type: 'object',
  properties: {
    weightKg: { type: 'number', minimum: 0, maximum: 600, description: 'Peso en kg (0 en peso corporal).' },
    reps: { type: 'integer', minimum: 0, maximum: 200 },
    durationSec: { type: 'integer', minimum: 0, maximum: 3600, description: 'Solo ejercicios por tiempo (plancha…).' },
    effort: {
      type: 'number',
      minimum: 1,
      maximum: 10,
      description: 'Esfuerzo 1-10. La app lo guarda por ejercicio: si no viene effort del ejercicio, se usa el máximo de las series.',
    },
    rir: {
      description: 'Repeticiones en reserva: "3+", "2", "1", "0", "fail", o un número.',
      anyOf: [{ type: 'string', enum: ['3+', '2', '1', '0', 'fail'] }, { type: 'number', minimum: 0 }],
    },
    fatigue: { type: 'string', enum: ['none', 'strength', 'breath', 'burn', 'pain'] },
    notes: { type: 'string' },
  },
  additionalProperties: false,
};

const exerciseSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Nombre como lo dijo el usuario; se busca en el catálogo sin tildes ni mayúsculas.' },
    exerciseId: { type: 'string', description: 'Id exacto del catálogo (de list_exercises). Gana sobre name.' },
    isNew: {
      type: 'boolean',
      description: 'Forzar ejercicio nuevo aunque el nombre se parezca a otros (requiere allowNewExercise: true).',
    },
    sets: { type: 'array', minItems: 1, maxItems: 20, items: setSchema },
    effort: { type: 'number', minimum: 1, maximum: 10, description: 'Esfuerzo percibido del ejercicio, 1-10.' },
    enjoyment: { type: 'string', enum: ['liked', 'neutral', 'disliked'], description: '¿Le gustó?' },
    primaryMuscle: {
      type: 'string',
      enum: ['pecho', 'espalda', 'hombros', 'biceps', 'triceps', 'antebrazo', 'cuadriceps', 'isquios', 'gluteos', 'pantorrillas', 'aductores', 'abductores', 'core'],
      description: 'Solo para ejercicios nuevos (allowNewExercise).',
    },
    equipment: {
      type: 'string',
      enum: ['maquina', 'mancuernas', 'barra', 'polea', 'peso_corporal', 'smith', 'banco'],
      description: 'Solo para ejercicios nuevos.',
    },
    measureType: { type: 'string', enum: ['reps', 'reps_per_side', 'time'], description: 'Solo para ejercicios nuevos.' },
  },
  required: ['sets'],
  additionalProperties: false,
};

const sessionProps = {
  date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'YYYY-MM-DD. Por defecto, hoy.' },
  routineDayName: {
    type: 'string',
    description: 'Día de rutina ("Superior A", "Día 1"…). Si coincide se vincula; "libre" = sesión libre.',
  },
  startTime: { type: 'string', pattern: '^\\d{2}:\\d{2}$', description: 'Hora local HH:MM de inicio. Por defecto 12:00.' },
  durationMin: { type: 'number', minimum: 1, maximum: 600, description: 'Duración. Si falta, 2,5 min por serie.' },
  exhaustion: { type: 'number', minimum: 1, maximum: 10, description: 'Cansancio general al terminar, 1-10.' },
  sleepQuality: { type: 'number', minimum: 1, maximum: 10 },
  ateBefore: { type: 'boolean' },
  wheyTiming: { type: 'string', enum: ['antes', 'despues', 'ambos', 'no'] },
  notes: { type: 'string' },
  exercises: { type: 'array', minItems: 1, maxItems: 40, items: exerciseSchema },
  allowNewExercise: {
    type: 'boolean',
    default: false,
    description: 'Crear en el catálogo los ejercicios que no existan (si no, error con candidatos).',
  },
  replace: {
    type: 'boolean',
    default: false,
    description: 'Reemplazar la sesión que ya exista con la misma fecha y día de rutina.',
  },
};

const dryRunProp = {
  dryRun: {
    type: 'boolean',
    default: false,
    description: 'true = no escribe nada; devuelve el diff JSON de lo que cambiaría.',
  },
};

const perimeter = (label) => ({ type: 'number', minimum: 5, maximum: 250, description: `${label} en cm.` });

export const TOOL_DEFINITIONS = [
  {
    name: 'get_summary',
    description:
      'Resumen de la cuenta de Gymcito: rutinas con sus días y ejercicios planificados, las últimas 10 sesiones con series, la última medición y conteos.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'list_exercises',
    description:
      'Catálogo de ejercicios (id, nombre, músculo, equipo, tipo de medida) para elegir el ejercicio correcto antes de cargar una sesión.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Filtro opcional por nombre (sin tildes ni mayúsculas).' } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'add_session',
    description:
      'Guarda una sesión de entrenamiento terminada en la cuenta (misma forma que una sesión cerrada en la app). Rechaza duplicados (misma fecha y día de rutina) salvo replace: true. Usá dryRun: true primero para revisar.',
    inputSchema: {
      type: 'object',
      properties: { ...sessionProps, ...dryRunProp },
      required: ['exercises'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_sessions_bulk',
    description:
      'Carga varias sesiones pasadas de una sola vez (historial). Si una falla, no se guarda ninguna. Usá dryRun: true primero.',
    inputSchema: {
      type: 'object',
      properties: {
        sessions: {
          type: 'array',
          minItems: 1,
          maxItems: 200,
          items: { type: 'object', properties: sessionProps, required: ['date', 'exercises'], additionalProperties: false },
        },
        ...dryRunProp,
      },
      required: ['sessions'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_measurement',
    description:
      'Anota peso corporal y/o perímetros de un día en Cuerpo. Si ese día ya tiene medición, la actualiza. Si es la más reciente, también actualiza el peso del perfil.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'YYYY-MM-DD. Por defecto, hoy.' },
        weightKg: { type: 'number', minimum: 20, maximum: 400 },
        brazoRelajado: perimeter('Brazo relajado'),
        brazoTension: perimeter('Brazo en tensión'),
        cintura: perimeter('Cintura'),
        cadera: perimeter('Cadera'),
        musloMaximo: perimeter('Muslo máximo'),
        musloMedio: perimeter('Muslo medio'),
        pantorrilla: perimeter('Pantorrilla'),
        fasting: { type: 'boolean', description: 'En ayunas.' },
        morning: { type: 'boolean', description: 'A la mañana.' },
        afterBathroom: { type: 'boolean' },
        noWorkout: { type: 'boolean', description: 'Sin entrenar antes.' },
        notes: { type: 'string' },
        ...dryRunProp,
      },
      additionalProperties: false,
    },
  },
];

// ---------------------------------------------------------------------------------------------
// Manejadores
// ---------------------------------------------------------------------------------------------

/**
 * @param {object} deps
 * @param {object} deps.db              ver amplify-db.mjs
 * @param {string} deps.email           correo de la cuenta
 * @param {object[]} [deps.seedExercises] catálogo de src/data/json/exercises.json
 * @param {() => Date} [deps.now]
 */
export function createToolHandlers({ db, email, seedExercises = [], now = () => new Date() }) {
  let ownerId = null;
  const getOwnerId = async () => {
    if (!email) throw new ToolInputError('Falta la variable de entorno GYMCITO_EMAIL con el correo de tu cuenta.');
    if (!ownerId) ownerId = await db.resolveOwnerId(email);
    return ownerId;
  };

  const readState = async () => {
    const id = await getOwnerId();
    const row = await db.readRow(id);
    if (!row) throw new ToolInputError(NO_ROW_MESSAGE);
    const state = normalizeState(row.state);
    if (!state) throw new ToolInputError('El estado guardado en la nube no tiene la forma de Gymcito; no lo toco.');
    return { id, row, state };
  };

  /**
   * Leer → aplicar → normalizar → escribir con guarda de revisión. Si otro dispositivo escribió
   * en el medio, vuelve a leer y reintenta (hasta 3 veces). Con dryRun devuelve el diff.
   */
  const mutate = async (apply, dryRun) => {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      const { id, row, state } = await readState();
      const result = apply(state);
      const nextState = normalizeState(result.state);
      if (!nextState) throw new Error('El estado resultante no pasó la normalización (bug del MCP).');
      const diff = jsonDiff(row.state, nextState);
      const { state: _omit, ...rest } = result;
      if (dryRun) {
        return { dryRun: true, written: false, baseRevision: row.revision, ...rest, diff };
      }
      if (await db.updateRow(id, nextState, row.revision)) {
        return { dryRun: false, written: true, revision: row.revision + 1, attempts: attempt, ...rest };
      }
    }
    throw new Error(
      `La cuenta cambió desde otro dispositivo ${MAX_RETRIES} veces seguidas mientras guardaba. Probá de nuevo.`
    );
  };

  const opts = () => ({ now: now(), seedExercises });

  return {
    async get_summary() {
      const { state } = await readState();
      return buildSummary(state);
    },

    async list_exercises(args = {}) {
      const { state } = await readState();
      let list = listExercises(state, seedExercises);
      const q = typeof args.query === 'string' ? args.query.trim() : '';
      if (q) {
        const nq = normalizeText(q);
        list = list.filter((e) => normalizeText(e.name).includes(nq) || e.id.includes(nq));
      }
      return { count: list.length, exercises: list };
    },

    async add_session(args = {}) {
      const { dryRun = false, ...session } = args;
      const out = await mutate((state) => applySessions(state, [session], opts()), dryRun === true);
      const { added, ...rest } = out;
      return { ...rest, session: added[0] };
    },

    async add_sessions_bulk(args = {}) {
      const { dryRun = false, sessions } = args;
      if (!Array.isArray(sessions) || sessions.length === 0) {
        throw new ToolInputError('sessions: tiene que ser una lista con al menos una sesión.');
      }
      const out = await mutate((state) => applySessions(state, sessions, opts()), dryRun === true);
      return {
        ...out,
        added: out.added.map((s) => ({
          id: s.id,
          date: s.date,
          routineDayName: s.routineDayName,
          blocks: s.blocks.length,
          sets: s.blocks.reduce((n, b) => n + b.sets.length, 0),
        })),
      };
    },

    async add_measurement(args = {}) {
      const { dryRun = false, ...input } = args;
      return mutate((state) => applyMeasurement(state, input, opts()), dryRun === true);
    },
  };
}

/** Ejecuta una herramienta y arma la respuesta MCP (texto JSON; isError en fallas). */
export async function runTool(handlers, name, args) {
  const handler = handlers[name];
  if (!handler) {
    return { isError: true, content: [{ type: 'text', text: `Herramienta desconocida: ${name}` }] };
  }
  try {
    const result = await handler(args ?? {});
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  } catch (err) {
    const payload = { error: err?.message ?? String(err) };
    if (err instanceof ToolInputError && err.details) payload.details = err.details;
    return { isError: true, content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
  }
}
