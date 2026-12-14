import { useState } from 'react';
import type { AppLanguage, TrainingGoal, UserProfile } from '../types/gym';
import { computeProteinRange } from '../utils/calculations';
import { COPY } from './copy';
import './landing.css';

interface OnboardingProps {
  language: AppLanguage;
  profile: UserProfile;
  onBack: () => void;
  /** `patch` vacío = el usuario eligió omitir. */
  onDone: (patch: Partial<UserProfile>) => void;
  /**
   * Se llama con el peso ingresado para anotarlo también como medición de hoy en Cuerpo
   * (por ejemplo con `store.logBodyWeight`). Si no se pasa, el peso solo queda en el perfil.
   */
  onCreateMeasurement?: (weightKg: number) => void;
}

const GOALS: TrainingGoal[] = ['gain_muscle', 'lose_fat', 'maintain'];
const DAYS_OPTIONS = [2, 3, 4, 5, 6];

function parseOptionalNumber(raw: string): number | null | 'invalid' {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : 'invalid';
}

function isValidWeight(w: number | null | 'invalid'): w is number {
  return typeof w === 'number' && w >= 30 && w <= 250;
}

/**
 * Primer ingreso: pide nombre, peso, talla, objetivo y días por semana. Todo es opcional
 * y se puede omitir. Con el peso se calcula la meta de proteína (1,6 a 2,2 g por kg).
 * TODO(backend): cuando exista el login de Amplify, esta pantalla va después de
 * registrarse y guarda en la tabla `profiles` (docs/03-BACKEND-AMPLIFY.md).
 */
export function Onboarding({
  language,
  profile,
  onBack,
  onDone,
  onCreateMeasurement,
}: OnboardingProps) {
  const t = COPY[language].onboarding;
  const [name, setName] = useState(profile.name ?? '');
  const [weight, setWeight] = useState(profile.weightKg ? String(profile.weightKg) : '');
  const [height, setHeight] = useState(profile.heightCm ? String(profile.heightCm) : '');
  const [goal, setGoal] = useState<TrainingGoal | undefined>(profile.goal);
  const [days, setDays] = useState<number | undefined>(profile.trainingDaysPerWeek);
  const [errors, setErrors] = useState<{ weight?: string; height?: string }>({});

  const typedWeight = parseOptionalNumber(weight);
  const proteinPreview = isValidWeight(typedWeight) ? computeProteinRange(typedWeight) : null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const w = parseOptionalNumber(weight);
    const h = parseOptionalNumber(height);
    const nextErrors: { weight?: string; height?: string } = {};
    if (w === 'invalid' || (w !== null && (w < 30 || w > 250))) nextErrors.weight = t.errWeight;
    if (h === 'invalid' || (h !== null && (h < 120 || h > 230))) nextErrors.height = t.errHeight;
    setErrors(nextErrors);
    if (nextErrors.weight || nextErrors.height) return;

    const patch: Partial<UserProfile> = {};
    if (name.trim()) patch.name = name.trim();
    if (typeof w === 'number') {
      patch.weightKg = w;
      const protein = computeProteinRange(w);
      patch.proteinGoalMin = protein.min;
      patch.proteinGoalMax = protein.max;
    }
    if (typeof h === 'number') {
      patch.heightCm = h;
      patch.heightToConfirm = false;
    }
    if (goal) patch.goal = goal;
    if (days) patch.trainingDaysPerWeek = days;
    if (typeof w === 'number') onCreateMeasurement?.(w);
    onDone(patch);
  };

  return (
    <div className="landing onboarding">
      <form className="glass-card onboarding-card" onSubmit={handleSubmit} noValidate>
        <div>
          <h1>{t.title}</h1>
          <p className="landing-lead">{t.subtitle}</p>
        </div>

        <label className="onboarding-field">
          <span>{t.name}</span>
          <input
            className="input"
            type="text"
            autoComplete="given-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <div className="grid-2">
          <label className="onboarding-field">
            <span>
              {t.weight} <em>· {t.optional}</em>
            </span>
            <input
              className="input"
              type="text"
              inputMode="decimal"
              value={weight}
              aria-invalid={Boolean(errors.weight)}
              onChange={(e) => {
                setWeight(e.target.value);
                setErrors((prev) => ({ ...prev, weight: undefined }));
              }}
            />
          </label>
          <label className="onboarding-field">
            <span>
              {t.height} <em>· {t.optional}</em>
            </span>
            <input
              className="input"
              type="text"
              inputMode="decimal"
              value={height}
              aria-invalid={Boolean(errors.height)}
              onChange={(e) => {
                setHeight(e.target.value);
                setErrors((prev) => ({ ...prev, height: undefined }));
              }}
            />
          </label>
        </div>
        {(errors.weight || errors.height) && (
          <div className="onboarding-error" role="alert">
            {errors.weight ?? errors.height}
          </div>
        )}
        {proteinPreview && (
          <div className="onboarding-hint" aria-live="polite">
            {t.proteinPreview(proteinPreview.min, proteinPreview.max)}
          </div>
        )}

        <fieldset className="onboarding-field onboarding-fieldset">
          <legend>
            {t.goal} <em>· {t.optional}</em>
          </legend>
          <div className="grid-3">
            {GOALS.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={goal === g}
                className={`btn btn-sm ${goal === g ? 'btn-primary' : 'btn-glass'}`}
                onClick={() => setGoal(goal === g ? undefined : g)}
              >
                {t.goals[g]}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="onboarding-field onboarding-fieldset">
          <legend>
            {t.days} <em>· {t.optional}</em>
          </legend>
          <div className="grid-5">
            {DAYS_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={days === n}
                className={`btn ${days === n ? 'btn-primary' : 'btn-solid'}`}
                onClick={() => setDays(days === n ? undefined : n)}
              >
                {n}
              </button>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="btn btn-lg btn-full btn-primary">
          {t.save}
        </button>
        <div className="row-between">
          <button type="button" className="btn btn-sm btn-glass" onClick={onBack}>
            {t.back}
          </button>
          <button type="button" className="btn btn-sm btn-glass" onClick={() => onDone({})}>
            {t.skip}
          </button>
        </div>
      </form>
    </div>
  );
}
