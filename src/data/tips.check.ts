// Prueba de la regla de "¿Sabías que…?": como máximo 2 veces por consejo y nunca dos veces en
// 30 días. Uso: npm run check:tips  (no la importa la app; vive acá para que tsc la revise).
import type { TipSeen } from '../types/gym';
import {
  TIPS,
  TIP_MAX_SHOWS,
  TIP_MIN_DAYS_BETWEEN,
  daysBetween,
  pickNextTip,
  recordTipShown,
  type Tip,
} from './tips';

let failures = 0;
function check(label: string, ok: boolean, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}${detail ? ` · ${detail}` : ''}`);
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Simula `days` días con `perDay` sesiones terminadas por día y devuelve el historial. */
function simulate(tips: Tip[], start: string, days: number, perDay: number) {
  let seen: Record<string, TipSeen> = {};
  const history: { id: string; date: string }[] = [];
  for (let i = 0; i < days; i++) {
    const today = addDays(start, i);
    for (let s = 0; s < perDay; s++) {
      const tip = pickNextTip(seen, today, tips);
      if (!tip) continue;
      history.push({ id: tip.id, date: today });
      seen = recordTipShown(seen, tip.id, today);
    }
  }
  return { seen, history };
}

function verifyRule(label: string, history: { id: string; date: string }[]) {
  const byTip = new Map<string, string[]>();
  for (const h of history) byTip.set(h.id, [...(byTip.get(h.id) ?? []), h.date]);
  let maxCount = 0;
  let minGap = Infinity;
  for (const dates of byTip.values()) {
    maxCount = Math.max(maxCount, dates.length);
    for (let i = 1; i < dates.length; i++) minGap = Math.min(minGap, daysBetween(dates[i - 1], dates[i]));
  }
  check(`${label}: ningún consejo más de ${TIP_MAX_SHOWS} veces`, maxCount <= TIP_MAX_SHOWS, `máximo ${maxCount}`);
  check(
    `${label}: nunca dos veces en ${TIP_MIN_DAYS_BETWEEN} días`,
    minGap >= TIP_MIN_DAYS_BETWEEN,
    minGap === Infinity ? 'ninguno repetido' : `menor separación ${minGap} días`
  );
  return byTip;
}

// 1) Uso intenso: 3 sesiones por día durante 2 años.
const intense = simulate(TIPS, '2027-01-01', 730, 3);
const byTip = verifyRule('3 por día, 2 años', intense.history);
check(
  'todos los consejos se mostraron exactamente 2 veces y después nunca más',
  TIPS.every((t) => byTip.get(t.id)?.length === TIP_MAX_SHOWS) &&
    intense.history.length === TIPS.length * TIP_MAX_SHOWS,
  `${intense.history.length} apariciones para ${TIPS.length} consejos`
);
check(
  'agotados: no hay más consejos',
  pickNextTip(intense.seen, '2030-01-01') === null
);

// 2) Prefiere los nunca vistos: los primeros N consejos son todos distintos.
const firstRound = intense.history.slice(0, TIPS.length).map((h) => h.id);
check('primero muestra todos los nuevos', new Set(firstRound).size === TIPS.length);

// 3) Uso normal: 4 sesiones por semana durante un año.
const normal: { id: string; date: string }[] = [];
let seen: Record<string, TipSeen> = {};
for (let i = 0; i < 365; i++) {
  if (![0, 1, 3, 4].includes(i % 7)) continue;
  const today = addDays('2027-03-01', i);
  const tip = pickNextTip(seen, today);
  if (!tip) continue;
  normal.push({ id: tip.id, date: today });
  seen = recordTipShown(seen, tip.id, today);
}
verifyRule('4 por semana, 1 año', normal);

// 4) Casos puntuales del límite de 30 días.
const one: Tip[] = [{ id: 'x', es: 'x', en: 'x' }];
const shownOnce = recordTipShown({}, 'x', '2027-01-01');
check('día 29: todavía no', pickNextTip(shownOnce, '2027-01-30', one) === null);
check('día 30: ya se puede', pickNextTip(shownOnce, '2027-01-31', one)?.id === 'x');
const shownTwice = recordTipShown(shownOnce, 'x', '2027-01-31');
check('después de la segunda vez, nunca más', pickNextTip(shownTwice, '2031-01-01', one) === null);
check('estado sin contadores (cuenta vieja) muestra el primero', pickNextTip(undefined, '2027-01-01')?.id === TIPS[0].id);

// 5) Ids únicos y textos en los dos idiomas.
check('ids únicos', new Set(TIPS.map((t) => t.id)).size === TIPS.length);
check('todos tienen es y en', TIPS.every((t) => t.es.trim() && t.en.trim()));

console.log(failures ? `\n${failures} fallas` : '\nTodo OK');
if (failures) throw new Error(`${failures} fallas`);
