import { useState } from 'react';
import type { AppLanguage, UserProfile } from '../types/gym';
import { COPY } from './copy';
import './landing.css';

interface OnboardingProps {
  language: AppLanguage;
  profile: UserProfile;
  onBack: () => void;
  /** `patch` vacío = el usuario eligió omitir. */
  onDone: (patch: Partial<UserProfile>) => void;
}

function parseOptionalNumber(raw: string): number | null | 'invalid' {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : 'invalid';
}

/**
 * Primer ingreso: pide nombre, peso y talla. Todo es opcional y se puede omitir.
 * TODO(backend): cuando exista el login de Amplify, esta pantalla va después de
 * registrarse y guarda en la tabla `profiles` (docs/03-BACKEND-AMPLIFY.md).
 */
export function Onboarding({ language, profile, onBack, onDone }: OnboardingProps) {
  const t = COPY[language].onboarding;
  const [name, setName] = useState(profile.name ?? '');
  const [weight, setWeight] = useState(profile.weightKg ? String(profile.weightKg) : '');
  const [height, setHeight] = useState(profile.heightCm ? String(profile.heightCm) : '');
  const [errors, setErrors] = useState<{ weight?: string; height?: string }>({});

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
    if (typeof w === 'number') patch.weightKg = w;
    if (typeof h === 'number') {
      patch.heightCm = h;
      patch.heightToConfirm = false;
    }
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
