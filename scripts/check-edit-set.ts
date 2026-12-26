// Prueba de las correcciones por voz (edit_set) sobre un estado de ejemplo.
// Uso: npm run check:edit
import { readFileSync } from 'node:fs';
import type { GymStore } from '../src/store/useGymStore';
import type { AppState, LoggedSet, Session } from '../src/types/gym';
import { createClientTools, createVoiceToolMemory } from '../src/voice/clientTools';

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const exercises = read('src/data/json/exercises.json') as AppState['exercises'];
const [a, b] = exercises.filter((e) => e.measureType === 'reps' && e.equipment !== 'peso_corporal');
const plank = exercises.find((e) => e.measureType === 'time')!;

let clock = 0;
const set = (exerciseId: string, n: number, weightKg: number | null, reps: number | null, durationSec: number | null = null): LoggedSet => ({
  id: `${exerciseId}-${n}-${clock}`, exerciseId, setNumber: n, weightKg, reps, durationSec, rir: null, fatigue: null,
  timestamp: new Date(1.8e12 + clock++ * 1000).toISOString(), toConfirm: reps === null && durationSec === null,
});
const session = (id: string, date: string, blocks: [string, LoggedSet[]][], endTime: string | null): Session => ({
  id, date, routineDayName: 'Superior A', splitGroup: 'upper', startTime: `${date}T10:00:00.000Z`, endTime, durationMin: null,
  exhaustion: null, sleepQuality: null, ateBefore: null, wheyTiming: null, chatLog: [],
  blocks: blocks.map(([ex, sets], i) => ({ id: `${id}-${i}`, order: i + 1, mode: 'individual', exerciseIds: [ex], sets, startedAt: '' })),
} as Session);

const make = (active = true) => {
  let state = {
    exercises, routines: read('src/data/json/routines.json'), activeRoutineId: 'rutina-propuesta', measurements: [], proteinLogs: [],
    activeSessionId: active ? 'hoy' : null,
    sessions: [
      session('hoy', '2026-12-25', [[a.id, [set(a.id, 1, 40, 10), set(a.id, 2, 40, 10), set(a.id, 3, 40, null)]], [plank.id, [set(plank.id, 1, 0, null, 30)]]], active ? null : 'x'),
      session('vieja', '2026-12-22', [[b.id, [set(b.id, 1, 80, 12), set(b.id, 2, 80, 12)]]], 'x'),
    ],
  } as unknown as AppState;
  const patchSets = (id: string, fn: (sets: LoggedSet[]) => LoggedSet[]) => {
    state = { ...state, sessions: state.sessions.map((s) => (s.id !== id ? s : { ...s, blocks: s.blocks.map((x) => ({ ...x, sets: fn(x.sets) })) })) };
  };
  const store = () => ({
    state,
    updateLoggedSet: (id: string, setId: string, p: Partial<LoggedSet>) => patchSets(id, (x) => x.map((s) => (s.id === setId ? { ...s, ...p } : s))),
    removeLoggedSet: (id: string, setId: string) => patchSets(id, (x) => x.filter((s) => s.id !== setId)),
  }) as unknown as GymStore;
  const tools = createClientTools(store, createVoiceToolMemory(), 'es');
  return {
    run: async (p: Record<string, unknown>) => JSON.parse(await tools.edit_set(p)),
    of: (id: string, ex: string) => state.sessions.find((s) => s.id === id)!.blocks.flatMap((x) => x.sets).filter((s) => s.exerciseId === ex),
  };
};

let failures = 0;
const check = (label: string, good: boolean, extra?: unknown) => {
  if (!good) failures++;
  console.log(`${good ? 'OK  ' : 'FAIL'} ${label}${good ? '' : ` ${JSON.stringify(extra)}`}`);
};
const show = (x: LoggedSet[]) => x.map((s) => `${s.reps ?? s.durationSec ?? '?'}x${s.weightKg}`).join(' ');

let t = make();
let r = await t.run({ exercise_name: a.name, reps: 8 });
check('sin número corrige la última y completa el dato que faltaba', show(t.of('hoy', a.id)) === '10x40 10x40 8x40' && !t.of('hoy', a.id)[2].toConfirm, r);
r = await t.run({ exercise_name: a.name, set_number: 2, weight_kg: '42,5' });
check('una serie puntual, solo el peso', show(t.of('hoy', a.id)) === '10x40 10x42.5 8x40' && r.before === '10x40kg', r);
r = await t.run({ exercise_name: a.name, all_sets: true, weight_kg: 30 });
check('todas las series', show(t.of('hoy', a.id)) === '10x30 10x30 8x30', r);
r = await t.run({ reps: 45 });
check('sin ejercicio corrige el último; por tiempo son segundos', t.of('hoy', plank.id)[0].durationSec === 45 && t.of('hoy', plank.id)[0].reps === null, r);
r = await t.run({ exercise_name: a.name, set_number: 1, delete: true });
check('borra la serie pedida', show(t.of('hoy', a.id)) === '10x30 8x30', r);
r = await t.run({ exercise_name: b.name, session_date: '2026-12-22', set_number: 1, reps: 9 });
check('sesión anterior por fecha', show(t.of('vieja', b.id)) === '9x80 12x80', r);
check('serie que no existe', (await t.run({ exercise_name: a.name, set_number: 7, reps: 5 })).error === 'set_number_out_of_range');
check('ejercicio que no hizo', (await t.run({ exercise_name: 'zumba', reps: 5 })).error === 'exercise_not_logged');
check('sin dato nuevo pregunta', (await t.run({ exercise_name: a.name })).error === 'missing_new_value');
check('peso imposible', (await t.run({ exercise_name: a.name, weight_kg: 4000 })).error === 'weight_out_of_range');
check('fecha sin sesión', (await t.run({ session_date: '2020-01-01', reps: 5 })).error === 'no_session_on_that_date');
check('los errores no cambiaron nada', show(t.of('hoy', a.id)) === '10x30 8x30');
const other = exercises.find((e) => e.id === 'curl-martillo')!;
r = await t.run({ exercise_name: other.name, reps: 5 });
check('un ejercicio parecido que no hizo no se corrige', r.error === 'exercise_not_logged', r);
r = await t.run({ exercise_name: a.name, set_number: 1, weight_kg: '32,5 kg', reps: 0 });
check('peso con unidad; repes 0 es "sin dato"', show(t.of('hoy', a.id)) === '10x32.5 8x30', r);
t = make(false);
r = await t.run({ exercise_name: b.name, weight_kg: 85 });
check('sin sesión en curso usa la última que tenga ese ejercicio', show(t.of('vieja', b.id)) === '12x80 12x85', r);

console.log(failures ? `\n${failures} fallas` : '\nTodo OK');
process.exit(failures ? 1 : 0);
