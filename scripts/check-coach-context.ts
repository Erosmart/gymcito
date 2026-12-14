// Prueba del saludo del coach en los cuatro estados (fase 1 de docs/09-PLAN-COACH-CONVERSACIONAL.md).
// Uso: npm run check:coach   (usa los JSON de demo de src/data/json, o private/data si existe)
import { existsSync, readFileSync } from 'node:fs';
import { buildCoachContext } from '../src/voice/coachContext';
import type { AppState, Session } from '../src/types/gym';
import { getTodayISO } from '../src/utils/calculations';

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const pick = (name: string) =>
  existsSync(`private/data/${name}.json`) ? read(`private/data/${name}.json`) : read(`src/data/json/${name}.json`);

const base: AppState = {
  version: 2,
  profile: { ...pick('profile'), name: 'Eros', onboardingDone: true },
  reference: pick('reference'),
  exercises: read('src/data/json/exercises.json'),
  routines: read('src/data/json/routines.json'),
  activeRoutineId: 'rutina-propuesta',
  sessions: pick('sessions'),
  activeSessionId: null,
  measurements: pick('measurements'),
  proteinLogs: pick('proteinLogs'),
};
const today = getTodayISO();
let failures = 0;
function check(label: string, state: AppState, expectCase: string, mustInclude: string[]) {
  for (const lang of ['es', 'en'] as const) {
    const ctx = buildCoachContext(state, lang);
    const okCase = ctx.case === expectCase;
    const okText = lang === 'en' || mustInclude.every((t) => ctx.firstMessage.includes(t));
    if (!okCase || !okText) failures++;
    console.log(`${okCase && okText ? 'OK ' : 'FAIL'} [${label} · ${lang}] (${ctx.case}) ${ctx.firstMessage}`);
    if (lang === 'es') console.log(`     vars: ${JSON.stringify(ctx.dynamicVariables)}`);
  }
}

// 1) Sin sesión, toca un día de la rutina.
const routine = base.routines.find((r) => r.id === base.activeRoutineId)!;
const noToday = { ...base, sessions: base.sessions.filter((s) => s.date !== today) };
const ctx1 = buildCoachContext(noToday, 'es');
const firstEx = base.exercises.find((e) => ctx1.firstMessage.includes(e.name));
check('propone el día', noToday, 'propose_day', ['Hoy te toca', firstEx?.name ?? '???']);
// Con historial de ese día, el saludo dice cuándo fue la última vez.
const hasSameDay = noToday.sessions.some((s) => s.endTime && s.routineDayName.startsWith(ctx1.firstMessage.match(/te toca ([^.]+)\./)?.[1] ?? '@@'));
if (hasSameDay && !ctx1.firstMessage.includes('La última vez fue')) { failures++; console.log('FAIL falta "La última vez fue"'); }

// 2) Sesión en curso con una serie del primer ejercicio.
const day = routine.days.find((d) => ctx1.firstMessage.includes(d.name)) ?? routine.days[0];
const exId = day.exercises[0].exerciseId;
const live: Session = {
  id: 'test-live', date: today, routineId: routine.id, routineDayId: day.id, routineDayName: day.name,
  splitGroup: day.splitGroup, startTime: new Date(Date.now() - 20 * 60000).toISOString(), endTime: null,
  durationMin: null, exhaustion: null, sleepQuality: null, ateBefore: null, wheyTiming: null,
  blocks: [{ id: 'b1', exerciseIds: [exId], mode: 'single', sets: [{ id: 's1', exerciseId: exId, setNumber: 1, weightKg: 10, reps: 10, durationSec: null, rir: null, fatigue: null, loggedAt: new Date().toISOString() }] } as never],
  chatLog: [],
};
check('sesión en curso', { ...noToday, sessions: [live, ...noToday.sessions], activeSessionId: live.id }, 'in_session', ['Seguimos con', day.name]);

// 3) Ya entrenó hoy.
const doneToday = { ...live, id: 'test-done', endTime: new Date().toISOString() };
check('ya entrenó hoy', { ...noToday, sessions: [doneToday, ...noToday.sessions] }, 'trained_today', ['Hoy ya entrenaste']);

// 4) Sin rutina.
check('sin rutina', { ...noToday, routines: [{ ...routine, days: [] }] }, 'no_routine', ['¿Qué querés entrenar hoy?']);

console.log(failures ? `\n${failures} fallas` : '\nTodo OK');
process.exit(failures ? 1 : 0);
