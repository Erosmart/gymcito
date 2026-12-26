// Prueba del saludo del coach en los cuatro estados (fase 1 de docs/09-PLAN-COACH-CONVERSACIONAL.md).
// Uso: npm run check:coach   (usa los JSON de demo de src/data/json, o private/data si existe)
import { existsSync, readFileSync } from 'node:fs';
import { buildCoachContext } from '../src/voice/coachContext';
import { exerciseHistory, progressSummary, recentSessions, HISTORY_MAX_SESSIONS } from '../src/voice/historyTools';
import { matchExercise } from '../src/voice/matchExercise';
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
check('propone el día', noToday, 'propose_day', ['te toca', firstEx?.name ?? '???']);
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

// 5) Herramientas de historial sobre un estado falso (no depende de los datos reales).
function assert(label: string, ok: boolean, detail: unknown = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'OK ' : 'FAIL'} [historial] ${label}${detail ? ` · ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
}
const isoDaysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const mkSet = (exerciseId: string, n: number, reps: number | null, weightKg: number | null, durationSec: number | null = null) => ({
  id: `s-${exerciseId}-${n}-${Math.random()}`, exerciseId, setNumber: n, weightKg, reps, durationSec, rir: null, fatigue: null,
  timestamp: new Date().toISOString(), toConfirm: false,
});
const mkSession = (id: string, ago: number, dayName: string, split: Session['splitGroup'], blocks: { ex: string; sets: [number | null, number | null, number | null?][]; effort?: number }[], notes?: string): Session => {
  const date = isoDaysAgo(ago);
  return {
    id, date, routineDayName: dayName, splitGroup: split, startTime: `${date}T18:00:00.000Z`, endTime: `${date}T19:00:00.000Z`,
    durationMin: 60, exhaustion: 7, sleepQuality: null, ateBefore: true, wheyTiming: 'antes', notes,
    blocks: blocks.map((b, i) => ({
      id: `${id}-b${i}`, order: i + 1, mode: 'individual' as const, exerciseIds: [b.ex], startedAt: `${date}T18:00:00.000Z`,
      effort: b.effort ?? null, enjoyment: b.effort ? ('liked' as const) : null,
      sets: b.sets.map(([r, w, d], j) => mkSet(b.ex, j + 1, r, w, d ?? null)),
    })),
    chatLog: [],
  };
};
const fakeSessions: Session[] = [
  mkSession('h1', 1, 'Superior A', 'upper', [
    { ex: 'press-pecho-sentado', sets: [[10, 42.5], [10, 42.5], [8, 42.5]], effort: 8 },
    { ex: 'remo-maquina', sets: [[12, 35], [12, 35]] },
  ], 'Buen día'),
  mkSession('h2', 4, 'Inferior A', 'lower', [
    { ex: 'prensa-45', sets: [[12, 100], [12, 100], [12, 100]], effort: 7 },
    { ex: 'plancha-baja', sets: [[null, null, 40], [null, null, 40]] },
  ]),
  mkSession('h3', 8, 'Superior A', 'upper', [{ ex: 'press-pecho-sentado', sets: [[10, 40], [10, 40], [10, 40]], effort: 7 }]),
  mkSession('h4', 15, 'Superior B', 'upper', [{ ex: 'press-pecho-sentado', sets: [[10, 37.5], [9, 37.5]] }]),
  mkSession('h5', 22, 'Superior A', 'upper', [{ ex: 'press-pecho-sentado', sets: [[8, 35]] }]),
  mkSession('h6', 29, 'Superior A', 'upper', [{ ex: 'press-pecho-sentado', sets: [[8, 32.5]] }]),
  mkSession('h7', 36, 'Superior A', 'upper', [{ ex: 'press-pecho-sentado', sets: [[8, 30]] }]),
  mkSession('h8', 43, 'Superior A', 'upper', [{ ex: 'press-pecho-sentado', sets: [[8, 30]] }]),
];
const fake: AppState = {
  ...base, sessions: fakeSessions, activeSessionId: null,
  measurements: [
    { id: 'm1', date: isoDaysAgo(1), weightKg: 72.4, conditions: { fasting: true, morning: true, afterBathroom: true, noWorkout: true } },
    { id: 'm2', date: isoDaysAgo(30), weightKg: 71.1, conditions: { fasting: true, morning: true, afterBathroom: true, noWorkout: true } },
  ],
};
type Hist = { ok: boolean; error?: string; candidates?: string[]; exercise?: string; times_done?: number; sessions?: { sets: string; date: string; weekday: string; days_ago: number; effort: number | null }[]; best?: { weight_kg: number }; e1rm_trend?: { direction: string } | null; next_time?: { weight_kg: number | null } };

const amb = exerciseHistory(fake, 'remo', { language: 'es' }) as Hist;
assert('nombre ambiguo → candidatos', amb.ok === false && amb.error === 'ambiguous_exercise' && (amb.candidates?.length ?? 0) >= 2, amb.candidates);
const nf = exerciseHistory(fake, 'zumba acuática', { language: 'es' }) as Hist;
assert('ejercicio inexistente → not_found', nf.ok === false && nf.error === 'exercise_not_found', nf.error);
const never = exerciseHistory(fake, 'fondera', { language: 'es' }) as Hist;
assert('nunca lo hizo → vacío claro', never.ok === true && never.times_done === 0 && never.sessions?.length === 0, { times_done: never.times_done });
const press1 = exerciseHistory(fake, 'press de pecho', { language: 'es', limit: 1 }) as Hist;
assert('limit 1 respetado', press1.sessions?.length === 1 && press1.times_done === 7, { n: press1.sessions?.length, total: press1.times_done });
assert('última vez = ayer con series agrupadas', press1.sessions?.[0].sets === '2x10@42.5kg, 8@42.5kg' && press1.sessions?.[0].days_ago === 1 && press1.sessions?.[0].effort === 8, press1.sessions?.[0]);
assert('trae weekday', typeof press1.sessions?.[0].weekday === 'string' && press1.sessions[0].weekday.length > 3, press1.sessions?.[0].weekday);
const pressAll = exerciseHistory(fake, 'press pecho sentado', { language: 'es', limit: 50 }) as Hist;
assert(`limit con tope ${HISTORY_MAX_SESSIONS}`, pressAll.sessions?.length === HISTORY_MAX_SESSIONS, pressAll.sessions?.length);
assert('récord y tendencia', pressAll.best?.weight_kg === 42.5 && pressAll.e1rm_trend?.direction === 'up', { best: pressAll.best, trend: pressAll.e1rm_trend?.direction });
assert('sugerencia próxima vez', pressAll.next_time !== undefined, pressAll.next_time);
const plank = exerciseHistory(fake, 'plancha baja', { language: 'es' }) as Hist;
assert('ejercicio por tiempo', plank.sessions?.[0].sets === '2x40s', plank.sessions?.[0].sets);
const excl = exerciseHistory(fake, 'press pecho sentado', { language: 'es', limit: 1, excludeSessionId: 'h1' }) as Hist;
assert('excluye la sesión en curso', excl.sessions?.[0].days_ago === 8, excl.sessions?.[0].date);

// 6) Cómo se les dice en el gimnasio.
const says = (q: string, expected: string, planned: string[] = []) => {
  const m = matchExercise(q, base.exercises, planned);
  assert(`"${q}" → ${expected}`, (m.exercise?.id ?? m.status) === expected, m.exercise?.name ?? m.candidates.map((e) => e.name));
};
says('jalon al pecho', 'jalon-pecho');
says('elevaciones laterales', 'vuelos-laterales');
says('sillón de cuádriceps', 'banca-cuadriceps');
says('dominadas asistidas', 'dominadas-asistidas');
says('camilla femoral', 'banca-isquios');
says('curl femoral', 'ambiguous');
says('press militar', 'ambiguous');
says('remo', 'remo-maquina', ['remo-maquina']);
says('remo con mancuernas', 'remo-mancuerna', ['remo-maquina']);
says('lat pulldown', 'jalon-pecho');

type Rec = { ok: boolean; total: number; sessions: { day: string; exercises: { name: string; sets: string }[]; whey_before: boolean | null }[]; days_logged?: string[] };
const rec = recentSessions(fake, { language: 'es', limit: 2 }) as Rec;
assert('recientes: limit 2', rec.sessions.length === 2 && rec.total === 8, { n: rec.sessions.length, total: rec.total });
assert('recientes: contenido', rec.sessions[0].day === 'Superior A' && rec.sessions[0].exercises[0].sets === '2x10@42.5kg, 8@42.5kg' && rec.sessions[0].whey_before === true, rec.sessions[0]);
const recB = recentSessions(fake, { language: 'es', routineDay: 'superior B' }) as Rec;
assert('recientes: filtro "superior B"', recB.sessions.length === 1 && recB.sessions[0].day === 'Superior B', recB.sessions.map((x) => x.day));
const recLegs = recentSessions(fake, { language: 'es', routineDay: 'piernas' }) as Rec;
assert('recientes: filtro "piernas"', recLegs.sessions.length === 1 && recLegs.sessions[0].day === 'Inferior A', recLegs.sessions.map((x) => x.day));
const recNone = recentSessions(fake, { language: 'es', routineDay: 'Full body' }) as Rec;
assert('recientes: día sin sesiones → vacío + días', recNone.sessions.length === 0 && (recNone.days_logged?.length ?? 0) > 0, recNone.days_logged);
const recEmpty = recentSessions({ ...fake, sessions: [] }, { language: 'es' }) as Rec;
assert('recientes: sin sesiones', recEmpty.ok && recEmpty.total === 0);
const recCap = recentSessions(fake, { language: 'es', limit: 99 }) as Rec;
assert('recientes: tope 6', recCap.sessions.length === 6, recCap.sessions.length);

const prog = progressSummary(fake, 'es') as { this_week: { sessions: number }; body_weight: { latest_kg: number; change_vs_month_ago_kg: number | null } | null; recent_prs: unknown[]; sessions_total: number };
assert('progreso: peso y cambio', prog.body_weight?.latest_kg === 72.4 && prog.body_weight?.change_vs_month_ago_kg === 1.3, prog.body_weight);
assert('progreso: récords y total', prog.recent_prs.length > 0 && prog.sessions_total === 8, { prs: prog.recent_prs.length });
const sizes = [JSON.stringify(pressAll).length, JSON.stringify(recCap).length, JSON.stringify(prog).length];
assert('respuestas compactas (< 4 KB)', sizes.every((n) => n < 4000), sizes);

console.log(failures ? `\n${failures} fallas` : '\nTodo OK');
process.exit(failures ? 1 : 0);
