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

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stem(word: string): string {
  const w = SYNONYMS[word] ?? word;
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

export interface ExerciseMatch {
  status: 'match' | 'ambiguous' | 'not_found';
  exercise?: Exercise;
  candidates: Exercise[];
}

/**
 * Busca el ejercicio que dijo el usuario en el catálogo, sin importar tildes ni mayúsculas.
 * `preferredIds` (los del día de rutina) suman un poco para desempatar.
 */
export function matchExercise(
  query: string,
  exercises: Exercise[],
  preferredIds: string[] = []
): ExerciseMatch {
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
      let score: number;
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
