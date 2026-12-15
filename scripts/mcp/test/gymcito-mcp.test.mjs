// Tests del MCP de Gymcito con una base en memoria (no toca ninguna cuenta real).
// Correr con: node --test scripts/mcp/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NO_ROW_MESSAGE, createToolHandlers, runTool } from '../lib/tools.mjs';
import { normalizeState } from '../lib/core.mjs';

const readJson = (p) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8'));
const EXERCISES = readJson('src/data/json/exercises.json');
const ROUTINES = readJson('src/data/json/routines.json');

const OWNER = 'user-123';
const EMAIL = 'prueba@ejemplo.com';

function baseState(extra = {}) {
  return {
    version: 2,
    profile: { name: 'Prueba', birthDate: '', heightCm: null, heightToConfirm: false, proteinGoalMin: 0, proteinGoalMax: 0, monthlyWeightGainGoal: '', preferSplitUpperLower: true, weightKg: 70 },
    reference: { isDemo: true },
    exercises: EXERCISES.slice(0, 40),
    routines: ROUTINES,
    activeRoutineId: 'rutina-propuesta',
    sessions: [],
    activeSessionId: null,
    measurements: [],
    proteinLogs: [],
    creatineLogs: [],
    tipsSeen: { 'tip-1': { count: 1, lastShown: '2026-12-01' } },
    ...extra,
  };
}

/** Doble en memoria de amplify-db.mjs. `onUpdate` permite simular otra escritura concurrente. */
function fakeDb(initialState, { onUpdate } = {}) {
  const store = {
    row: initialState ? { state: structuredClone(initialState), revision: 5 } : null,
    writes: 0,
    reads: 0,
  };
  return {
    store,
    async resolveOwnerId(email) {
      if (email !== EMAIL) throw new Error('no hay cuenta');
      return OWNER;
    },
    async readRow(ownerId) {
      assert.equal(ownerId, OWNER);
      store.reads++;
      return store.row ? structuredClone(store.row) : null;
    },
    async updateRow(ownerId, state, knownRevision) {
      assert.equal(ownerId, OWNER);
      if (onUpdate) onUpdate(store);
      if (!store.row || store.row.revision !== knownRevision) return false;
      store.row = { state: structuredClone(state), revision: knownRevision + 1 };
      store.writes++;
      return true;
    },
  };
}

const handlersFor = (db) =>
  createToolHandlers({ db, email: EMAIL, seedExercises: EXERCISES, now: () => new Date('2026-12-14T15:00:00') });

const SUPERIOR_A = {
  date: '2026-12-14',
  routineDayName: 'superior a',
  notes: 'Buena sesión',
  exercises: [
    {
      name: 'PRESS PÉCHO sentado',
      effort: 8,
      enjoyment: 'liked',
      sets: [
        { weightKg: 40, reps: 10, rir: 2 },
        { weightKg: 40, reps: 10, rir: '1' },
        { weightKg: 40, reps: 9, rir: 'fail', notes: 'última dura' },
      ],
    },
  ],
};

test('dryRun no escribe y devuelve el diff con la sesión nueva', async () => {
  const db = fakeDb(baseState());
  const out = await handlersFor(db).add_session({ ...SUPERIOR_A, dryRun: true });
  assert.equal(db.store.writes, 0);
  assert.equal(out.dryRun, true);
  assert.equal(out.written, false);
  const addOp = out.diff.find((d) => d.op === 'add' && d.path.startsWith('/sessions[id=ses_'));
  assert.ok(addOp, 'el diff incluye la sesión agregada');
  assert.equal(addOp.value.routineDayId, 'prop-sup-a');
  // No hay cambios fuera de sessions.
  assert.deepEqual(new Set(out.diff.map((d) => d.path.split('[')[0])), new Set(['/sessions']));
});

test('add_session guarda una sesión cerrada con la forma de la app', async () => {
  const db = fakeDb(baseState());
  const out = await handlersFor(db).add_session(SUPERIOR_A);
  assert.equal(out.written, true);
  assert.equal(out.revision, 6);
  assert.equal(db.store.row.revision, 6);
  const [s] = db.store.row.state.sessions;
  assert.match(s.id, /^ses_[0-9a-z]+_[0-9a-z]{1,5}$/);
  assert.equal(s.date, '2026-12-14');
  assert.equal(s.routineId, 'rutina-propuesta');
  assert.equal(s.routineDayId, 'prop-sup-a');
  assert.equal(s.routineDayName, 'Superior A');
  assert.equal(s.splitGroup, 'upper');
  assert.ok(s.endTime && s.durationMin >= 1, 'terminada: endTime y durationMin');
  assert.equal(new Date(s.endTime) - new Date(s.startTime), s.durationMin * 60000);
  assert.equal(s.exhaustion, null);
  assert.equal(s.notes, 'Buena sesión');
  assert.equal(s.chatLog.length, 1);
  const [b] = s.blocks;
  assert.deepEqual(
    { order: b.order, mode: b.mode, exerciseIds: b.exerciseIds, effort: b.effort, enjoyment: b.enjoyment },
    { order: 1, mode: 'individual', exerciseIds: ['press-pecho-sentado'], effort: 8, enjoyment: 'liked' }
  );
  assert.equal(b.completedAt, b.sets[2].timestamp);
  assert.deepEqual(b.sets.map((x) => x.setNumber), [1, 2, 3]);
  assert.deepEqual(b.sets.map((x) => x.rir), ['2', '1', 'fail']);
  assert.deepEqual(b.sets.map((x) => x.toConfirm), [false, false, false]);
  assert.equal(b.sets[2].note, 'última dura');
  assert.ok(b.sets[0].timestamp < b.sets[1].timestamp && b.sets[1].timestamp < b.sets[2].timestamp);
  for (const set of b.sets) {
    assert.deepEqual(Object.keys(set).sort(), [
      'durationSec', 'exerciseId', 'fatigue', 'id', 'reps', 'rir', 'setNumber', 'timestamp', 'toConfirm', 'weightKg',
      ...(set.note ? ['note'] : []),
    ].sort());
  }
  // Conserva claves que el MCP no conoce (campos nuevos de la app).
  assert.deepEqual(db.store.row.state.tipsSeen, baseState().tipsSeen);
  // Lo que se escribe ya está normalizado: normalizar de nuevo no cambia nada.
  assert.deepEqual(normalizeState(db.store.row.state), db.store.row.state);
});

test('rechaza duplicados (misma fecha y día) salvo replace: true', async () => {
  const db = fakeDb(baseState());
  const h = handlersFor(db);
  await h.add_session(SUPERIOR_A);
  const dup = await runTool(h, 'add_session', SUPERIOR_A);
  assert.equal(dup.isError, true);
  assert.match(dup.content[0].text, /replace: true/);
  assert.equal(db.store.writes, 1);
  const out = await h.add_session({ ...SUPERIOR_A, replace: true });
  assert.equal(out.replaced.length, 1);
  assert.equal(db.store.row.state.sessions.length, 1);
});

test('ejercicio desconocido: error con candidatos; allowNewExercise lo crea', async () => {
  const db = fakeDb(baseState());
  const h = handlersFor(db);
  const input = { date: '2026-12-10', exercises: [{ name: 'Zercher carry', sets: [{ weightKg: 50, reps: 8 }] }] };
  const res = await runTool(h, 'add_session', input);
  assert.equal(res.isError, true);
  const payload = JSON.parse(res.content[0].text);
  assert.match(payload.error, /allowNewExercise/);
  assert.ok(Array.isArray(payload.details.candidates));
  const out = await h.add_session({
    ...input,
    allowNewExercise: true,
    exercises: [{ ...input.exercises[0], primaryMuscle: 'espalda', equipment: 'barra' }],
  });
  assert.equal(out.newExercises.length, 1);
  const created = db.store.row.state.exercises.at(-1);
  assert.equal(created.name, 'Zercher carry');
  assert.equal(created.primaryMuscle, 'espalda');
  assert.equal(db.store.row.state.sessions[0].blocks[0].exerciseIds[0], created.id);
  assert.equal(db.store.row.state.sessions[0].routineDayName, 'Sesión libre');
  // Nombre parecido a varios: ambiguo aunque haya allowNewExercise, salvo isNew: true.
  const amb = { date: '2026-12-11', allowNewExercise: true, exercises: [{ name: 'Remo pendlay', sets: [{ weightKg: 50, reps: 8 }] }] };
  const ambRes = await runTool(h, 'add_session', amb);
  assert.equal(ambRes.isError, true);
  assert.match(ambRes.content[0].text, /isNew/);
  const forced = await h.add_session({ ...amb, exercises: [{ ...amb.exercises[0], isNew: true }] });
  assert.equal(forced.newExercises[0].name, 'Remo pendlay');
});

test('conflicto de revisión: vuelve a leer y reintenta sin pisar el cambio ajeno', async () => {
  let first = true;
  const db = fakeDb(baseState(), {
    onUpdate(store) {
      if (!first) return;
      first = false;
      // Otro dispositivo guarda en el medio (agrega un registro de proteína).
      store.row = {
        state: { ...store.row.state, proteinLogs: [{ date: '2026-12-14', reachedGoal: true }] },
        revision: store.row.revision + 1,
      };
    },
  });
  const out = await handlersFor(db).add_session(SUPERIOR_A);
  assert.equal(out.attempts, 2);
  assert.equal(db.store.row.revision, 7);
  assert.equal(db.store.row.state.proteinLogs.length, 1);
  assert.equal(db.store.row.state.sessions.length, 1);
});

test('se rinde después de 3 conflictos seguidos', async () => {
  const db = fakeDb(baseState(), {
    onUpdate(store) {
      store.row = { ...store.row, revision: store.row.revision + 1 };
    },
  });
  const res = await runTool(handlersFor(db), 'add_session', SUPERIOR_A);
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /3 veces/);
  assert.equal(db.store.writes, 0);
});

test('cuenta sin fila: mensaje claro', async () => {
  const res = await runTool(handlersFor(fakeDb(null)), 'get_summary', {});
  assert.equal(res.isError, true);
  assert.equal(JSON.parse(res.content[0].text).error, NO_ROW_MESSAGE);
});

test('bulk: todo o nada, y ordena más nueva primero', async () => {
  const db = fakeDb(baseState());
  const h = handlersFor(db);
  const bad = await runTool(h, 'add_sessions_bulk', {
    sessions: [
      { ...SUPERIOR_A, date: '2026-12-01' },
      { date: '2026-12-03', exercises: [{ name: 'xyz inexistente', sets: [{ weightKg: 1, reps: 1 }] }] },
    ],
  });
  assert.equal(bad.isError, true);
  assert.match(bad.content[0].text, /sessions\[1\]/);
  assert.equal(db.store.writes, 0);
  const out = await h.add_sessions_bulk({
    sessions: [
      { ...SUPERIOR_A, date: '2026-12-01' },
      { date: '2026-12-03', routineDayName: 'Inferior A', exercises: [{ name: 'prensa', sets: [{ weightKg: 100, reps: 12, effort: 7 }, { weightKg: 100, reps: 12, effort: 9 }] }] },
    ],
  });
  assert.equal(out.added.length, 2);
  const dates = db.store.row.state.sessions.map((s) => s.date);
  assert.deepEqual(dates, ['2026-12-03', '2026-12-01']);
  const inf = db.store.row.state.sessions[0];
  assert.equal(inf.splitGroup, 'lower');
  assert.equal(inf.blocks[0].effort, 9, 'esfuerzo del bloque = máximo de las series');
});

test('add_measurement crea, actualiza el mismo día y pone el peso del perfil', async () => {
  const db = fakeDb(baseState());
  const h = handlersFor(db);
  const dry = await h.add_measurement({ date: '2026-12-14', weightKg: 72.4, dryRun: true });
  assert.equal(db.store.writes, 0);
  assert.ok(dry.diff.some((d) => d.path === '/profile/weightKg' && d.value === 72.4));
  await h.add_measurement({ date: '2026-12-14', weightKg: 72.4, fasting: true, morning: true });
  let m = db.store.row.state.measurements[0];
  assert.equal(m.weightKg, 72.4);
  assert.deepEqual(m.conditions, {
    fasting: true, morning: true, afterBathroom: false, noWorkout: false, toConfirm: false, contextLabel: 'Mañana en ayunas',
  });
  assert.equal(db.store.row.state.profile.weightKg, 72.4);
  await h.add_measurement({ date: '2026-12-14', cintura: 80 });
  assert.equal(db.store.row.state.measurements.length, 1);
  m = db.store.row.state.measurements[0];
  assert.equal(m.cintura, 80);
  assert.equal(m.weightKg, 72.4);
  // Una medición vieja no pisa el peso del perfil.
  await h.add_measurement({ date: '2026-11-01', weightKg: 69 });
  assert.equal(db.store.row.state.profile.weightKg, 72.4);
  assert.deepEqual(db.store.row.state.measurements.map((x) => x.date), ['2026-12-14', '2026-11-01']);
});

test('get_summary y list_exercises', async () => {
  const db = fakeDb(baseState());
  const h = handlersFor(db);
  await h.add_session(SUPERIOR_A);
  const sum = await h.get_summary();
  assert.equal(sum.counts.sessions, 1);
  assert.equal(sum.lastSessions[0].exercises[0].name, 'Press pecho sentado');
  assert.ok(sum.routines[0].days[0].exercises[0].name);
  const list = await h.list_exercises({ query: 'pécho' });
  assert.ok(list.exercises.some((e) => e.id === 'press-pecho-sentado'));
  const all = await h.list_exercises({});
  assert.equal(all.count, EXERCISES.length, 'incluye los del repo que la cuenta no tiene');
});
