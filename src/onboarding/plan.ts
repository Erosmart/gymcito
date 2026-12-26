import type {
  InjuryArea,
  OnboardingStepId,
  SplitPreference,
  TrainingExperience,
  TrainingGoal,
  UserProfile,
} from '../types/gym';

/** Pasos del onboarding, en orden. */
export const ONBOARDING_STEPS: OnboardingStepId[] = [
  'experience',
  'days',
  'goal',
  'injuries',
  'measures',
  'split',
];

export function isStepAnswered(profile: UserProfile, step: OnboardingStepId): boolean {
  switch (step) {
    case 'experience':
      return profile.experience != null;
    case 'days':
      return typeof profile.trainingDaysPerWeek === 'number';
    case 'goal':
      return profile.goal != null;
    case 'injuries':
      return Array.isArray(profile.injuries);
    case 'measures':
      return profile.measuresChoice != null;
    case 'split':
      return profile.splitPreference != null;
  }
}

export function pendingSteps(profile: UserProfile): OnboardingStepId[] {
  return ONBOARDING_STEPS.filter((s) => !isStepAnswered(profile, s));
}

/** Primer paso sin responder (para retomar); si están todos, el último (la recomendación). */
export function firstPendingStep(profile: UserProfile): OnboardingStepId {
  return pendingSteps(profile)[0] ?? 'split';
}

/** true si eligió "Seguir más tarde" y todavía no terminó el onboarding. */
export function isProfileIncomplete(profile: UserProfile): boolean {
  return profile.onboardingDone === true && profile.onboardingStatus === 'pending';
}

/** Tipo de día en la semana recomendada. */
export type DayKind = 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'rest' | 'light';

/** Días de la semana (lunes = 0) en los que se entrena, según cuántos días por semana. */
const TRAINING_SLOTS: Record<number, number[]> = {
  1: [2],
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
  7: [0, 1, 2, 3, 4, 5, 6],
};

const SEQUENCES: Record<SplitPreference, DayKind[]> = {
  full_body: ['full'],
  upper_lower: ['upper', 'lower'],
  ul_ppl: ['upper', 'lower', 'push', 'pull', 'legs'],
  ppl: ['push', 'pull', 'legs'],
};

/** Semana de 7 días (lunes a domingo) para una división y una cantidad de días. */
export function buildWeek(split: SplitPreference, daysPerWeek: number): DayKind[] {
  const days = Math.min(7, Math.max(1, Math.round(daysPerWeek)));
  const slots = TRAINING_SLOTS[days];
  const seq = SEQUENCES[split];
  const week: DayKind[] = Array(7).fill('rest');
  slots.forEach((slot, i) => {
    week[slot] = seq[i % seq.length];
  });
  // Con 7 días, el domingo queda liviano: el descanso también es parte del plan.
  if (days === 7) week[6] = 'light';
  return week;
}

/** Cuántas veces por semana toca cada tipo de día (sin descanso). */
export function countKinds(week: DayKind[]): Partial<Record<DayKind, number>> {
  const out: Partial<Record<DayKind, number>> = {};
  for (const k of week) {
    if (k === 'rest') continue;
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/** Motivos por los que se recomienda algo; la pantalla los traduce. */
export type RecommendationReason =
  | 'few_days'
  | 'three_beginner'
  | 'three_trained'
  | 'four_days'
  | 'five_trained'
  | 'five_beginner'
  | 'six_plus';

/** Avisos extra según experiencia, objetivo y molestias. */
export type RecommendationNote =
  | 'beginner'
  | 'returning'
  | 'lose_fat'
  | 'strength'
  | 'health'
  | 'rest_days'
  | 'injuries';

export interface SplitRecommendation {
  days: number;
  recommended: SplitPreference;
  alternatives: SplitPreference[];
  reason: RecommendationReason;
  notes: RecommendationNote[];
}

/**
 * Recomendación general (no es una prescripción) de cómo dividir la semana:
 *   1–2 días: cuerpo completo · 3: cuerpo completo (o superior/inferior si ya entrena)
 *   4: superior/inferior · 5: superior/inferior + empuje/tirón/piernas (o S/I si recién empieza)
 *   6–7: empuje/tirón/piernas, con un día liviano si son 7.
 */
export function recommendSplit(input: {
  days?: number;
  experience?: TrainingExperience;
  goal?: TrainingGoal;
  injuries?: InjuryArea[];
}): SplitRecommendation {
  const days = Math.min(7, Math.max(1, Math.round(input.days ?? 3)));
  const newer = input.experience === 'beginner' || input.experience === 'returning';
  let recommended: SplitPreference;
  let reason: RecommendationReason;
  let alternatives: SplitPreference[];

  if (days <= 2) {
    recommended = 'full_body';
    reason = 'few_days';
    // Con un solo día, superior / inferior dejaría las piernas sin entrenar.
    alternatives = days === 1 ? [] : ['upper_lower'];
  } else if (days === 3) {
    if (newer || input.goal === 'health' || input.goal === 'lose_fat') {
      recommended = 'full_body';
      reason = 'three_beginner';
      alternatives = ['upper_lower', 'ppl'];
    } else {
      recommended = 'full_body';
      reason = 'three_trained';
      alternatives = ['upper_lower', 'ppl'];
    }
  } else if (days === 4) {
    recommended = 'upper_lower';
    reason = 'four_days';
    alternatives = ['full_body', 'ppl'];
  } else if (days === 5) {
    if (newer) {
      recommended = 'upper_lower';
      reason = 'five_beginner';
      alternatives = ['ul_ppl', 'full_body'];
    } else {
      recommended = 'ul_ppl';
      reason = 'five_trained';
      alternatives = ['upper_lower', 'ppl'];
    }
  } else {
    recommended = 'ppl';
    reason = 'six_plus';
    alternatives = ['upper_lower', 'ul_ppl'];
  }

  const notes: RecommendationNote[] = [];
  if (input.experience === 'beginner') notes.push('beginner');
  if (input.experience === 'returning') notes.push('returning');
  if (input.goal === 'lose_fat') notes.push('lose_fat');
  if (input.goal === 'strength') notes.push('strength');
  if (input.goal === 'health') notes.push('health');
  if (days >= 6) notes.push('rest_days');
  if (input.injuries && input.injuries.length > 0) notes.push('injuries');

  return { days, recommended, alternatives, reason, notes };
}

/**
 * Rutina de los JSON más parecida a la división elegida (si existe en el estado).
 * Cuerpo completo → "Rutina actual del gimnasio" (4 días de cuerpo completo);
 * superior/inferior → "Rutina propuesta". Las demás no tienen rutina cargada todavía.
 */
export function routineIdForSplit(split: SplitPreference): string | null {
  if (split === 'full_body') return 'rutina-actual';
  if (split === 'upper_lower') return 'rutina-propuesta';
  return null;
}
