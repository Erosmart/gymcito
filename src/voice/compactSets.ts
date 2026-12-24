/**
 * Series en formato corto para el coach: "3x10@40kg" = 3 series de 10 con 40 kg; "2x30s" = 2 de
 * 30 segundos. Módulo chico aparte porque coachContext (bundle principal) también lo usa.
 */
import type { Exercise, LoggedSet } from '../types/gym';

const kg = (w: number) => `${Math.round(w * 100) / 100}kg`;

export function setToken(s: LoggedSet, isTime: boolean): string {
  if (isTime || (s.reps === null && s.durationSec !== null)) {
    return `${s.durationSec ?? '?'}s${s.weightKg ? `@${kg(s.weightKg)}` : ''}`;
  }
  return `${s.reps ?? '?'}@${s.weightKg === null ? '?kg' : kg(s.weightKg)}`;
}

/** Series agrupadas: 10@40, 10@40, 8@40 → "2x10@40kg, 8@40kg". */
export function compactSets(sets: LoggedSet[], exercise?: Exercise): string {
  const isTime = exercise?.measureType === 'time';
  const parts: { token: string; n: number }[] = [];
  for (const s of sets) {
    const token = setToken(s, isTime);
    const last = parts[parts.length - 1];
    if (last && last.token === token) last.n++;
    else parts.push({ token, n: 1 });
  }
  return parts.map((p) => (p.n > 1 ? `${p.n}x${p.token}` : p.token)).join(', ');
}
