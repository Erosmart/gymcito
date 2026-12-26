/** Buscador del catálogo: sin tildes, por partes del nombre, en español o inglés y con apodos. */
import { APP_COPY } from '../i18n/appCopy';
import type { AppLanguage, Exercise, MuscleGroup } from '../types/gym';

/** id → [nombre en inglés, otras formas de llamarlo]. Los nombres del catálogo están en español. */
const ALIASES: Record<string, [string, string]> = {
  'press-pecho-sentado': ['Seated chest press', 'machine bench plano empuje'],
  'press-inclinado-mancuernas': ['Incline dumbbell press', 'bench banca superior'],
  mariposa: ['Pec deck', 'machine chest fly flye peck apertura contractora'],
  'banca-convergente': ['Converging chest press', 'bench press machine hammer'],
  'jalon-pecho': ['Lat pulldown', 'pull down dorsalera tiron'],
  dominadas: ['Pull-ups', 'pullup barra fija'],
  'dominadas-asistidas': ['Assisted or negative pull-ups', 'pullup barra fija'],
  'remo-maquina': ['Machine row', 'seated rowing'],
  'remo-mancuerna': ['One-arm dumbbell row', 'single serrucho'],
  'banco-lumbar': ['Back extension', 'hyperextension hiperextension espinales lower'],
  'press-militar-maquina': ['Machine shoulder press', 'overhead military'],
  'vuelos-laterales': ['Lateral raises', 'side elevaciones'],
  'elevacion-lateral-polea': ['Cable lateral raise', 'side vuelos'],
  'vuelos-frontales': ['Front raises', 'elevaciones'],
  'elevacion-frontal-polea': ['Cable front raise', 'vuelos'],
  'encogimiento-hombro-barra': ['Barbell shrug', 'trapecio traps'],
  'banco-scott': ['Preacher curl', 'predicador'],
  'curl-martillo': ['Hammer curl', ''],
  'curl-inclinado': ['Incline dumbbell curl', ''],
  'curl-alternado': ['Alternating curl', 'alternate dumbbell'],
  'curl-21': ['21s curl with isometric hold', 'veintiuno'],
  'press-frances': ['Skull crushers', 'french press lying extension rompecraneos'],
  fondera: ['Dip machine', 'fondos paralelas seated'],
  'prensa-45': ['45° leg press', ''],
  'sentadilla-smith': ['Smith machine squat', 'multipower'],
  'banca-cuadriceps': ['Leg extension', 'sillon camilla'],
  'sentadilla-isometrica': ['Wall sit', 'pared isometric squat'],
  'subir-bajar-step': ['Step-ups', 'stepup cajon escalon box'],
  'peso-muerto-rumano': ['Dumbbell Romanian deadlift', 'rdl'],
  'banca-isquios': ['Lying leg curl', 'femoral'],
  'sillon-isquios': ['Seated leg curl', 'femoral'],
  'patada-gluteos-polea': ['Cable glute kickback', 'kick back'],
  'pantorrilla-sentado': ['Seated calf raise', 'soleo soleus'],
  'banca-pantorrillas': ['Standing calf raise machine', 'parado'],
  'aductor-maquina': ['Hip adduction machine', ''],
  'sillon-abductor': ['Hip abduction machine', ''],
  'abdominales-cortos': ['Crunches', 'encogimientos'],
  'plancha-baja': ['Forearm plank', 'low tabla'],
  'plancha-alta': ['High plank', 'tabla'],
  'plancha-subo-bajo': ['Up-down plank', 'tabla'],
  escaladores: ['Mountain climbers', ''],
  'abdominales-bisagra': ['Single-leg V-up', 'one leg navaja'],
  'abdominales-oblicuos': ['Oblique crunches', ''],
  'press-inclinado-maquina': ['Incline press machine (plates)', 'chest plate loaded'],
  'hip-thrust': ['Hip thrust', 'empuje cadera puente bridge'],
  'curl-muneca': ['Wrist curl', ''],
  'curl-invertido': ['Reverse curl', ''],
  'curl-muneca-invertido': ['Reverse wrist curl', ''],
  'dominadas-negativas': ['Negative pull-ups', 'pullup barra fija'],
  'press-militar-mancuernas': ['Dumbbell shoulder press', 'overhead military'],
  'triceps-polea-barra': ['Triceps pushdown', 'push down cable bar'],
};

const MUSCLE_WORDS: Record<MuscleGroup, string> = {
  pecho: 'pectorales pecs',
  espalda: 'dorsales lats',
  hombros: 'deltoides delts',
  biceps: 'brazos arms',
  triceps: 'brazos arms',
  antebrazo: 'brazos arms',
  cuadriceps: 'piernas legs',
  isquios: 'piernas legs isquiotibiales',
  gluteos: 'piernas legs cola',
  pantorrillas: 'piernas legs gemelos calf',
  aductores: 'piernas legs entrepierna',
  abductores: 'piernas legs',
  core: 'abs abdomen panza',
};

const STOPWORDS = new Set(['de', 'del', 'con', 'en', 'el', 'la', 'los', 'las', 'al', 'a', 'y', 'o', 'para', 'the', 'with', 'on', 'of', 'for']);

const clean = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Nombre en inglés para mostrar al lado del nombre del catálogo (null en español o si es propio). */
export function englishName(exercise: Exercise, language: AppLanguage): string | null {
  if (language !== 'en') return null;
  const name = ALIASES[exercise.id]?.[0];
  return name && clean(name) !== clean(exercise.name) ? name : null;
}

const indexed = new WeakMap<Exercise, { names: string; all: string }>();
function indexOf(ex: Exercise) {
  let entry = indexed.get(ex);
  if (!entry) {
    const [english, extra] = ALIASES[ex.id] ?? ['', ''];
    const names = ` ${clean(`${ex.name} ${english}`)}`;
    const labels = [APP_COPY.es, APP_COPY.en].flatMap((c) => [c.muscles[ex.primaryMuscle], c.equipment[ex.equipment]]);
    const rest = [extra, MUSCLE_WORDS[ex.primaryMuscle], ...labels].filter(Boolean).join(' ');
    entry = { names, all: `${names} ${clean(rest)}` };
    indexed.set(ex, entry);
  }
  return entry;
}

/** Plural → singular, para que "curls" o "elevaciones" encuentren "curl" y "elevación". */
const singular = (w: string) => {
  if (w.length <= 3) return w;
  // "pres" es "press" a medio escribir, no un plural.
  if (/..[dlnr]es$/.test(w)) return w.slice(0, -2);
  return /[^s]s$/.test(w) ? w.slice(0, -1) : w;
};

/** Todas las palabras tienen que aparecer. Primero van los que coinciden por el nombre. */
export function searchExercises(exercises: Exercise[], query: string): Exercise[] {
  const words = clean(query).split(' ').filter(Boolean);
  const useful = words.filter((w) => !STOPWORDS.has(w));
  const terms = (useful.length > 0 ? useful : words).map(singular);
  if (terms.length === 0) return exercises;
  const byName: Exercise[] = [];
  const byOther: Exercise[] = [];
  for (const ex of exercises) {
    const { names, all } = indexOf(ex);
    if (terms.every((w) => names.includes(w))) byName.push(ex);
    else if (terms.every((w) => names.includes(w) || all.includes(` ${w}`))) byOther.push(ex);
  }
  return [...byName, ...byOther];
}

/** Ejercicio que ya tiene ese nombre, sin mirar tildes ni mayúsculas. */
export function findSameName(exercises: Exercise[], name: string): Exercise | undefined {
  const wanted = clean(name);
  return wanted ? exercises.find((e) => clean(e.name) === wanted) : undefined;
}
