import { englishName } from '../data/exerciseSearch';
import type { Exercise } from '../types/gym';

/** Palabras que no ayudan a distinguir ejercicios ("press DE pecho CON mancuernas"). */
const STOPWORDS = new Set([
  'de', 'del', 'con', 'en', 'la', 'el', 'los', 'las', 'a', 'al', 'y', 'o', 'un', 'una', 'para',
  'por', 'the', 'with', 'on', 'of', 'ejercicio', 'hice', 'hago',
]);

/** Sinónimos frecuentes al hablar → palabra que usa el catálogo. */
const SYNONYMS: Record<string, string> = {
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

/**
 * Nombres completos que se usan en el gimnasio y no se parecen al del catálogo, o se parecen más a
 * otro ("elevaciones laterales" son los vuelos, no la polea). Con dos ids, se pregunta cuál.
 */
const NICKNAMES: [ids: string[], phrases: string[]][] = [
  [['vuelos-laterales'], ['elevaciones laterales', 'elevaciones laterales con mancuernas', 'lateral raise']],
  [['vuelos-frontales'], ['elevaciones frontales', 'elevaciones frontales con mancuernas', 'front raise']],
  [['mariposa'], ['pec deck', 'peck deck', 'contractora']],
  [['banca-convergente'], ['press convergente', 'pecho convergente']],
  [['jalon-pecho'], ['polea al pecho', 'tirón al pecho', 'dorsalera']],
  [['dominadas'], ['pull up']],
  [['dominadas-asistidas'], ['dominadas asistidas']],
  [['remo-mancuerna'], ['serrucho', 'remo serrucho']],
  [['banco-lumbar'], ['espinales', 'hiperextensiones']],
  [['encogimiento-hombro-barra'], ['trapecio']],
  [['press-militar-maquina', 'press-militar-mancuernas'], ['press de hombros']],
  [['press-militar-maquina'], ['press de hombros en máquina']],
  [['press-militar-mancuernas'], ['press de hombros con mancuernas']],
  [['banco-scott'], ['curl scott', 'curl en banco scott', 'predicador', 'curl predicador']],
  [['press-frances'], ['rompecráneos']],
  [['fondera'], ['fondos en máquina', 'fondos sentado']],
  [['prensa-45'], ['prensa de piernas', 'prensa inclinada']],
  [['sentadilla-smith'], ['sentadilla en multipower', 'sentadilla guiada']],
  [
    ['banca-cuadriceps'],
    ['sillón de cuádriceps', 'camilla de cuádriceps', 'extensión de cuádriceps', 'extensión de piernas'],
  ],
  [['banca-isquios', 'sillon-isquios'], ['femoral', 'curl femoral']],
  [['banca-isquios'], ['camilla femoral', 'femoral acostado', 'curl femoral acostado']],
  [['sillon-isquios'], ['sillón femoral', 'femoral sentado', 'curl femoral sentado']],
  [['aductor-maquina'], ['sillón de aductores', 'aductores en máquina']],
  [['sillon-abductor'], ['abductores en máquina']],
  [['hip-thrust'], ['empuje de cadera']],
];

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stem(word: string): string {
  const w = Object.prototype.hasOwnProperty.call(SYNONYMS, word) ? SYNONYMS[word] : word;
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s')) return w.slice(0, -1);
  return w;
}

function tokens(text: string): string[] {
  return normalizeText(text)
    .split(' ')
    .filter((w) => w && !STOPWORDS.has(w))
    .map(stem);
}

/** Las mismas palabras en cualquier orden dan la misma clave ("" si no queda ninguna). */
const wordKey = (text: string) => [...new Set(tokens(text))].sort().join(' ');

const NICKNAME_IDS = new Map(
  NICKNAMES.flatMap(([ids, phrases]) => phrases.map((p): [string, string[]] => [wordKey(p), ids]))
);

export interface ExerciseMatch {
  status: 'match' | 'ambiguous' | 'not_found';
  exercise?: Exercise;
  candidates: Exercise[];
}

const found = (exercise: Exercise, candidates: Exercise[] = [exercise]): ExerciseMatch => ({
  status: 'match',
  exercise,
  candidates,
});

/** Puntaje de cada ejercicio según las palabras en común con el nombre que devuelve `nameOf`. */
function matchByWords(
  query: string,
  exercises: Exercise[],
  preferred: Set<string>,
  nameOf: (e: Exercise) => string | null
): { result: ExerciseMatch; score: number } {
  const q = normalizeText(query);
  const qTokens = tokens(query);

  const scored = exercises
    .map((exercise) => {
      const rawName = nameOf(exercise) ?? '';
      const name = normalizeText(rawName);
      const nTokens = tokens(rawName);
      let score = 0;
      let hitQ = 0;
      if (qTokens.length > 0 && nTokens.length > 0) {
        const nSet = new Set(nTokens);
        const qSet = new Set(qTokens);
        hitQ = qTokens.filter((t) => nSet.has(t)).length / qTokens.length;
        const hitN = nTokens.filter((t) => qSet.has(t)).length / nTokens.length;
        score = 0.7 * hitQ + 0.3 * hitN;
      }
      if (name && (name.includes(q) || (q.length >= 6 && q.includes(name)))) score = Math.max(score, 0.85);
      if (score > 0 && preferred.has(exercise.id)) score += 0.08;
      return { exercise, score, hitQ };
    })
    .filter((s) => s.score >= 0.34)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return { result: { status: 'not_found', candidates: [] }, score: 0 };

  const [best, second] = scored;
  const candidates = scored.slice(0, 4).map((s) => s.exercise);
  const clear =
    (best.score >= 0.6 && (!second || best.score - second.score >= 0.12)) ||
    (scored.length === 1 && best.score >= 0.5);
  // "Remo", con un solo remo en el plan de hoy: es ese. Tiene que incluir todo lo que dijo.
  const near = scored.filter((s) => best.score - s.score < 0.12);
  const onlyPlanned =
    best.score >= 0.8 &&
    best.hitQ === 1 &&
    preferred.has(best.exercise.id) &&
    near.filter((s) => preferred.has(s.exercise.id)).length === 1;
  return {
    result: clear || onlyPlanned ? found(best.exercise, candidates) : { status: 'ambiguous', candidates },
    score: best.score,
  };
}

/**
 * Busca el ejercicio que dijo el usuario en el catálogo, sin importar tildes ni mayúsculas, por su
 * nombre, por cómo se le dice en el gimnasio o por su nombre en inglés.
 * `preferredIds` (los del día de rutina) desempatan.
 */
export function matchExercise(
  query: string,
  exercises: Exercise[],
  preferredIds: string[] = []
): ExerciseMatch {
  const q = normalizeText(query);
  if (!q) return { status: 'not_found', candidates: [] };

  const exact = exercises.find((e) => normalizeText(e.name) === q);
  if (exact) return found(exact);

  const preferred = new Set(preferredIds);
  const english = (e: Exercise) => englishName(e, 'en');
  const key = wordKey(query);
  if (key) {
    // Las mismas palabras que el nombre, en otro orden o en singular.
    const same = exercises.filter((e) => wordKey(e.name) === key);
    if (same.length === 1) return found(same[0]);

    const ids = NICKNAME_IDS.get(key) ?? [];
    const named = exercises.filter((e) => ids.includes(e.id));
    const planned = named.filter((e) => preferred.has(e.id));
    if (named.length === 1) return found(named[0]);
    if (planned.length === 1) return found(planned[0], named);
    if (named.length > 1) return { status: 'ambiguous', candidates: named };

    const sameEnglish = exercises.filter((e) => wordKey(english(e) ?? '') === key);
    if (sameEnglish.length === 1) return found(sameEnglish[0]);
  }

  const byName = matchByWords(query, exercises, preferred, (e) => e.name);
  if (byName.result.status === 'match') return byName.result;
  const byEnglish = matchByWords(query, exercises, preferred, english);
  return byEnglish.score > byName.score ? byEnglish.result : byName.result;
}
