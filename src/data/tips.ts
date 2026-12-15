import type { AppLanguage, TipSeen } from '../types/gym';

/**
 * "¿Sabías que…?": mitos de gimnasio desarmados con evidencia, uno al terminar cada sesión.
 *
 * Regla (la prueba `npm run check:tips`):
 *   - cada consejo se muestra como máximo DOS veces en total;
 *   - nunca dos veces dentro de la misma ventana de 30 días (la segunda vez tiene que ser
 *     30 días o más después de la primera);
 *   - después de la segunda vez no se muestra nunca más.
 * Se prefieren los que nunca se mostraron; entre los vistos una vez, el más viejo.
 * Los contadores viven en `state.tipsSeen` para que se sincronicen entre dispositivos.
 */
export interface Tip {
  id: string;
  es: string;
  en: string;
}

export const TIP_MAX_SHOWS = 2;
export const TIP_MIN_DAYS_BETWEEN = 30;

export const TIPS: Tip[] = [
  {
    id: 'spot-reduction',
    es: 'No existe la quema de grasa localizada: hacer abdominales fortalece el abdomen, pero no baja la panza en particular. La grasa se pierde en todo el cuerpo cuando hay déficit calórico sostenido.',
    en: 'Spot reduction is a myth: crunches strengthen your abs, but they do not burn belly fat in particular. Fat is lost across the whole body when you keep a calorie deficit over time.',
  },
  {
    id: 'creatine-kidneys',
    es: 'La creatina no daña los riñones en personas sanas. Se confunde con la creatinina, un marcador de función renal en sangre: suenan parecido pero no son lo mismo. Tomar creatina puede subir un poco la creatinina en un análisis, así que avisale a tu médico si te hacés uno.',
    en: 'Creatine does not harm the kidneys in healthy people. It gets confused with creatinine, a blood marker of kidney function: they sound alike but are not the same thing. Taking creatine can slightly raise creatinine on a blood test, so tell your doctor if you get one.',
  },
  {
    id: 'failure-every-set',
    es: 'No hace falta ir al fallo en todas las series. Terminar a 1 a 3 repeticiones del fallo da resultados muy parecidos para ganar músculo, con menos fatiga y menos riesgo.',
    en: 'You do not need to train to failure on every set. Stopping 1 to 3 reps short of failure gives very similar muscle gains, with less fatigue and less risk.',
  },
  {
    id: 'muscle-to-fat',
    es: 'El músculo no se convierte en grasa. Son tejidos distintos: si dejás de entrenar podés perder músculo y, si comés de más, ganar grasa, pero uno no se transforma en el otro.',
    en: 'Muscle does not turn into fat. They are different tissues: if you stop training you can lose muscle and, if you overeat, gain fat, but one never becomes the other.',
  },
  {
    id: 'sweat-fat',
    es: 'Más sudor no es más grasa quemada. El sudor es agua que usás para enfriarte; lo que bajás en la balanza después de transpirar vuelve cuando te hidratás.',
    en: 'More sweat does not mean more fat burned. Sweat is water your body uses to cool down; the weight you lose by sweating comes back when you drink.',
  },
  {
    id: 'sleep-protein',
    es: 'El músculo crece mientras te recuperás, no durante la serie. Dormir bien (7 a 9 horas) y llegar a tu proteína diaria pesan tanto como el entrenamiento.',
    en: 'Muscle grows while you recover, not during the set. Good sleep (7 to 9 hours) and hitting your daily protein matter as much as the training itself.',
  },
  {
    id: 'women-bulky',
    es: 'Levantar pesas no hace que una mujer "se ponga grande" por accidente. Ganar mucha masa muscular lleva años de entrenamiento y comida pensados para eso; lo habitual es ganar fuerza y forma.',
    en: 'Lifting weights does not make women "bulky" by accident. Building a lot of muscle takes years of training and eating for that goal; the usual result is more strength and shape.',
  },
  {
    id: 'soreness',
    es: 'Las agujetas no indican que entrenaste bien. Aparecen más con ejercicios nuevos o con mucha fase excéntrica, y van bajando a medida que te adaptás aunque sigas progresando.',
    en: 'Soreness is not a sign of a good workout. It shows up more with new exercises or lots of lowering phase, and fades as you adapt even while you keep progressing.',
  },
  {
    id: 'protein-window',
    es: 'La "ventana anabólica" de 30 minutos es más amplia de lo que se dice. Lo que más importa es la proteína total del día, repartida en varias comidas.',
    en: 'The 30-minute "anabolic window" is much wider than people say. What matters most is your total daily protein, spread over several meals.',
  },
  {
    id: 'light-weights-tone',
    es: 'No hay pesos "para tonificar" y pesos "para crecer". Con cargas livianas o pesadas se gana músculo si las series terminan cerca del fallo; las pesadas desarrollan más la fuerza máxima.',
    en: 'There are no "toning" weights and "bulking" weights. Light and heavy loads both build muscle when sets end close to failure; heavy loads build more maximal strength.',
  },
  {
    id: 'cardio-kills-gains',
    es: 'Hacer cardio no "se come" tus músculos. En cantidades razonables mejora tu salud y tu recuperación; solo mucho volumen de cardio puede frenar un poco las ganancias de fuerza.',
    en: 'Cardio does not "eat" your muscle. In reasonable amounts it improves health and recovery; only very high cardio volume may slightly slow strength gains.',
  },
  {
    id: 'stretch-before',
    es: 'Estirar antes de entrenar no previene lesiones por sí solo. Sirve más una entrada en calor con movimientos parecidos al ejercicio y series livianas.',
    en: 'Stretching before training does not prevent injuries on its own. A warm-up with movements similar to the exercise and a few light sets works better.',
  },
  {
    id: 'more-is-better',
    es: 'Más volumen no siempre es mejor. Pasado cierto punto, sumar series agrega fatiga sin agregar resultados; progresar de a poco en carga o repeticiones es lo que manda.',
    en: 'More volume is not always better. Past a point, extra sets add fatigue without adding results; small, steady progress in load or reps is what drives gains.',
  },
  {
    id: 'squat-knees',
    es: 'Que las rodillas pasen la punta de los pies en la sentadilla no es peligroso de por sí. Es normal según tu cuerpo; importa más controlar el movimiento y la carga.',
    en: 'Knees going past your toes in a squat is not dangerous by itself. It is normal depending on your build; controlling the movement and the load matters more.',
  },
  {
    id: 'carbs-at-night',
    es: 'Comer carbohidratos a la noche no engorda más que a otra hora. Lo que cuenta es lo que comés en todo el día y en la semana.',
    en: 'Eating carbs at night is not more fattening than at any other time. What counts is what you eat across the whole day and week.',
  },
];

/** Días enteros entre dos fechas YYYY-MM-DD (b − a). */
export function daysBetween(a: string, b: string): number {
  const ta = Date.UTC(Number(a.slice(0, 4)), Number(a.slice(5, 7)) - 1, Number(a.slice(8, 10)));
  const tb = Date.UTC(Number(b.slice(0, 4)), Number(b.slice(5, 7)) - 1, Number(b.slice(8, 10)));
  return Math.round((tb - ta) / 86_400_000);
}

/** ¿Se puede mostrar este consejo hoy? */
export function isTipEligible(seen: TipSeen | undefined, today: string): boolean {
  if (!seen || seen.count <= 0) return true;
  if (seen.count >= TIP_MAX_SHOWS) return false;
  return daysBetween(seen.lastShown, today) >= TIP_MIN_DAYS_BETWEEN;
}

/**
 * Elige el próximo consejo (función pura). Primero los que nunca se mostraron, en el orden de
 * la lista; si no queda ninguno, el visto una vez hace más tiempo (y hace 30 días o más).
 * Devuelve null cuando no hay ninguno elegible.
 */
export function pickNextTip(
  tipsSeen: Record<string, TipSeen> | undefined,
  today: string,
  tips: Tip[] = TIPS
): Tip | null {
  const seen = tipsSeen ?? {};
  const fresh = tips.find((t) => !seen[t.id] || seen[t.id].count <= 0);
  if (fresh) return fresh;
  const eligible = tips
    .filter((t) => isTipEligible(seen[t.id], today))
    .sort((a, b) => seen[a.id].lastShown.localeCompare(seen[b.id].lastShown));
  return eligible[0] ?? null;
}

/** Devuelve los contadores con el consejo anotado como mostrado hoy (función pura). */
export function recordTipShown(
  tipsSeen: Record<string, TipSeen> | undefined,
  tipId: string,
  today: string
): Record<string, TipSeen> {
  const prev = tipsSeen?.[tipId];
  return { ...(tipsSeen ?? {}), [tipId]: { count: (prev?.count ?? 0) + 1, lastShown: today } };
}

export function tipText(tip: Tip, language: AppLanguage): string {
  return language === 'en' ? tip.en : tip.es;
}
