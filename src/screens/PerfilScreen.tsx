import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Globe,
  ListChecks,
  LogOut,
  Palette,
  Save,
  Sparkles,
  Upload,
  UserRound,
} from 'lucide-react';
import { APP_COPY, LANGUAGE_NAMES } from '../i18n/appCopy';
import type { GymStore } from '../store/useGymStore';
import type { AppLanguage, OnboardingStepId, TrainingGoal, UserProfile } from '../types/gym';
import { importBackupFile } from '../utils/backup';
import { computeProteinRange } from '../utils/calculations';
import { buildWeek, firstPendingStep, isProfileIncomplete, pendingSteps } from '../onboarding/plan';
import { WeekStrip } from '../onboarding/WeekStrip';
import {
  THEME_PREFERENCES,
  getThemePreference,
  setThemePreference,
  type ThemePreference,
} from '../theme';

interface PerfilScreenProps {
  store: GymStore;
  language: AppLanguage;
  /** Email de la cuenta de Amplify; sin cuenta no se muestra la sección de sesión. */
  accountEmail?: string | null;
  onSignOut?: () => void;
  onShowLanding?: () => void;
  /** Reabre el onboarding (en el primer paso pendiente o desde el que se pida). */
  onResumeOnboarding?: (from?: OnboardingStepId) => void;
}

const GOALS: TrainingGoal[] = ['gain_muscle', 'lose_fat', 'strength', 'health', 'maintain'];
const DAYS_OPTIONS = [1, 2, 3, 4, 5, 6, 7];
const LANGUAGES: AppLanguage[] = ['es', 'en'];

function parseOptionalNumber(raw: string): number | null | 'invalid' {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : 'invalid';
}

/**
 * Perfil: datos personales, objetivo, días por semana, meta de proteína calculada desde el
 * peso, idioma, cuenta y respaldo. App.tsx la monta como una pestaña más.
 */
export function PerfilScreen({
  store,
  language,
  accountEmail,
  onSignOut,
  onShowLanding,
  onResumeOnboarding,
}: PerfilScreenProps) {
  const { state } = store;
  const { profile } = state;
  const t = APP_COPY[language];
  const pf = t.perfil;
  const st = t.setup;
  const incomplete = isProfileIncomplete(profile);

  const [name, setName] = useState(profile.name ?? '');
  const [height, setHeight] = useState(profile.heightCm ? String(profile.heightCm) : '');
  const [weight, setWeight] = useState(profile.weightKg ? String(profile.weightKg) : '');
  const [goal, setGoal] = useState<TrainingGoal | undefined>(profile.goal);
  const [days, setDays] = useState<number | undefined>(profile.trainingDaysPerWeek);
  const [errors, setErrors] = useState<{ weight?: string; height?: string }>({});
  const [status, setStatus] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [theme, setTheme] = useState<ThemePreference>(getThemePreference);
  const themeLabels: Record<ThemePreference, string> = {
    light: pf.themeLight,
    dark: pf.themeDark,
    system: pf.themeSystem,
  };

  // Si un dato cambia por fuera del formulario (respaldo, otro dispositivo, Cuerpo), se muestra
  // el nuevo: con el viejo, "Guardar cambios" lo pisaría.
  useEffect(() => setName(profile.name ?? ''), [profile.name]);
  useEffect(() => setHeight(profile.heightCm ? String(profile.heightCm) : ''), [profile.heightCm]);
  useEffect(() => setWeight(profile.weightKg ? String(profile.weightKg) : ''), [profile.weightKg]);
  useEffect(() => setGoal(profile.goal), [profile.goal]);
  useEffect(() => setDays(profile.trainingDaysPerWeek), [profile.trainingDaysPerWeek]);

  // La meta se calcula con el peso que está escrito (aunque no se haya guardado todavía).
  const parsedWeight = parseOptionalNumber(weight);
  const weightForProtein =
    typeof parsedWeight === 'number' && parsedWeight >= 30 && parsedWeight <= 250
      ? parsedWeight
      : null;
  const proteinRange = useMemo(
    () => (weightForProtein !== null ? computeProteinRange(weightForProtein) : null),
    [weightForProtein]
  );
  const proteinAlreadyApplied =
    proteinRange !== null &&
    proteinRange.min === profile.proteinGoalMin &&
    proteinRange.max === profile.proteinGoalMax;

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    const w = parseOptionalNumber(weight);
    const h = parseOptionalNumber(height);
    const nextErrors: { weight?: string; height?: string } = {};
    if (w === 'invalid' || (w !== null && (w < 30 || w > 250))) nextErrors.weight = pf.errWeight;
    if (h === 'invalid' || (h !== null && (h < 120 || h > 230))) nextErrors.height = pf.errHeight;
    setErrors(nextErrors);
    if (nextErrors.weight || nextErrors.height) {
      setStatus(null);
      return;
    }

    const patch: Partial<UserProfile> = {
      name: name.trim(),
      heightCm: typeof h === 'number' ? h : null,
      goal,
      trainingDaysPerWeek: days,
    };
    if (typeof h === 'number') patch.heightToConfirm = false;
    store.updateProfile(patch);

    if (typeof w === 'number' && w !== profile.weightKg) {
      // También queda como medición del día en Cuerpo (y actualiza profile.weightKg).
      store.logBodyWeight(w);
    } else if (w === null && profile.weightKg != null) {
      store.updateProfile({ weightKg: null });
    }
    setStatus(pf.saved);
  };

  const handleApplyProtein = () => {
    if (!proteinRange) return;
    store.updateProfile({ proteinGoalMin: proteinRange.min, proteinGoalMax: proteinRange.max });
    setStatus(pf.proteinApplied);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupStatus(null);
    const result = await importBackupFile(file, store, language);
    if (result) setBackupStatus(result);
  };

  return (
    <div className="stack-md">
      <div className="screen-header">
        <div>
          <h1 className="screen-title">{pf.title}</h1>
          <p className="screen-subtitle">{pf.subtitle}</p>
        </div>
      </div>

      <div className="desk-cols">
      <div className="desk-col">
      {/* Cuenta */}
      <div className="glass-card-compact stack-sm">
        <div className="section-label" style={{ margin: 0 }}>
          {pf.account}
        </div>
        {accountEmail ? (
          <div className="row-between" style={{ gap: 10 }}>
            <div className="row-center" style={{ minWidth: 0 }}>
              <UserRound size={18} color="var(--accent-primary)" />
              <div style={{ minWidth: 0 }}>
                <div className="text-xs text-muted">{pf.signedInAs}</div>
                <div className="font-bold text-sm" style={{ overflowWrap: 'anywhere' }}>
                  {accountEmail}
                </div>
              </div>
            </div>
            {onSignOut && (
              <button type="button" className="btn btn-sm btn-glass" onClick={onSignOut}>
                <LogOut size={15} /> {pf.signOut}
              </button>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            {pf.localOnly}
          </p>
        )}
      </div>

      {/* Tu plan: lo que respondió en el onboarding (división, molestias) */}
      <div className="glass-card-compact stack-sm">
        <div className="row-center section-label" style={{ margin: 0 }}>
          <ListChecks size={13} /> {st.profileTitle}
        </div>
        {incomplete && (
          <div className="text-sm font-bold">
            {st.cardTitle} · {st.cardMissing(Math.max(1, pendingSteps(profile).length))}
          </div>
        )}
        <dl className="profile-plan">
          <div>
            <dt>{st.split}</dt>
            <dd>{profile.splitPreference ? st.splitNames[profile.splitPreference] : st.noSplit}</dd>
          </div>
          {profile.experience && (
            <div>
              <dt>{st.experience}</dt>
              <dd>{st.experienceNames[profile.experience]}</dd>
            </div>
          )}
          <div>
            <dt>{st.injuries}</dt>
            <dd>
              {profile.injuries === undefined
                ? '—'
                : profile.injuries.length === 0
                  ? st.noInjuries
                  : profile.injuries.map((a) => st.injuryNames[a]).join(', ')}
              {profile.injuriesNote ? ` (${profile.injuriesNote})` : ''}
            </dd>
          </div>
        </dl>
        {profile.splitPreference && profile.trainingDaysPerWeek && (
          <WeekStrip
            week={buildWeek(profile.splitPreference, profile.trainingDaysPerWeek)}
            language={language}
          />
        )}
        {onResumeOnboarding && (
          <button
            type="button"
            className={`btn btn-full ${incomplete ? 'btn-primary' : 'btn-glass'}`}
            onClick={() =>
              onResumeOnboarding(incomplete ? firstPendingStep(profile) : 'experience')
            }
          >
            {incomplete ? st.cardAction : st.redo}
          </button>
        )}
      </div>

      {/* Idioma: se guarda al tocar */}
      <div className="glass-card-compact stack-sm">
        <div className="row-center section-label" style={{ margin: 0 }}>
          <Globe size={13} /> {pf.language}
        </div>
        <div className="grid-2" role="radiogroup" aria-label={pf.language}>
          {LANGUAGES.map((lng) => (
            <button
              key={lng}
              type="button"
              role="radio"
              aria-checked={language === lng}
              lang={lng}
              className={`btn ${language === lng ? 'btn-primary' : 'btn-glass'}`}
              onClick={() => store.updateProfile({ language: lng })}
            >
              {LANGUAGE_NAMES[lng]}
            </button>
          ))}
        </div>
      </div>

      {/* Tema: claro, oscuro o el del sistema; se guarda al tocar */}
      <div className="glass-card-compact stack-sm">
        <div className="row-center section-label" style={{ margin: 0 }}>
          <Palette size={13} /> {pf.theme}
        </div>
        <div className="grid-3" role="radiogroup" aria-label={pf.theme}>
          {THEME_PREFERENCES.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={theme === option}
              className={`btn ${theme === option ? 'btn-primary' : 'btn-glass'}`}
              onClick={() => {
                setThemePreference(option);
                setTheme(option);
              }}
            >
              {themeLabels[option]}
            </button>
          ))}
        </div>
      </div>

      </div>
      <div className="desk-col">
      {/* Datos, objetivo y días */}
      <form className="glass-card stack-md" onSubmit={handleSave} noValidate>
        <div className="font-bold">{pf.aboutYou}</div>

        <div className="stack-xs">
          <label className="section-label" htmlFor="profile-name" style={{ margin: 0 }}>
            {t.common.name}
          </label>
          <input
            id="profile-name"
            className="input"
            type="text"
            autoComplete="given-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setStatus(null);
            }}
          />
        </div>

        <div className="grid-2">
          <div className="stack-xs">
            <label className="section-label" htmlFor="profile-weight" style={{ margin: 0 }}>
              {pf.weight}
            </label>
            <input
              id="profile-weight"
              className="input"
              type="text"
              inputMode="decimal"
              value={weight}
              aria-invalid={Boolean(errors.weight)}
              aria-describedby={errors.weight ? 'profile-weight-error' : 'profile-weight-hint'}
              onChange={(e) => {
                setWeight(e.target.value);
                setErrors((prev) => ({ ...prev, weight: undefined }));
                setStatus(null);
              }}
            />
          </div>
          <div className="stack-xs">
            <label className="section-label" htmlFor="profile-height" style={{ margin: 0 }}>
              {pf.height}
            </label>
            <input
              id="profile-height"
              className="input"
              type="text"
              inputMode="decimal"
              value={height}
              aria-invalid={Boolean(errors.height)}
              aria-describedby={errors.height ? 'profile-height-error' : undefined}
              onChange={(e) => {
                setHeight(e.target.value);
                setErrors((prev) => ({ ...prev, height: undefined }));
                setStatus(null);
              }}
            />
          </div>
        </div>
        <div id="profile-weight-hint" className="text-xs text-muted">
          {pf.weightHint}
        </div>
        {(errors.weight || errors.height) && (
          <div className="text-xs" role="alert" style={{ color: 'var(--danger)' }}>
            {errors.weight && <div id="profile-weight-error">{errors.weight}</div>}
            {errors.height && <div id="profile-height-error">{errors.height}</div>}
          </div>
        )}

        <div className="stack-xs">
          <span className="section-label" style={{ margin: 0 }}>
            {pf.goal}
          </span>
          <div className="grid-2" role="radiogroup" aria-label={pf.goal}>
            {GOALS.map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={goal === g}
                className={`btn btn-sm ${goal === g ? 'btn-primary' : 'btn-glass'}`}
                onClick={() => {
                  setGoal(g);
                  setStatus(null);
                }}
              >
                {t.goals[g]}
              </button>
            ))}
          </div>
        </div>

        <div className="stack-xs">
          <span className="section-label" style={{ margin: 0 }}>
            {pf.daysPerWeek}
          </span>
          <div
            className="grid-6"
            style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}
            role="radiogroup"
            aria-label={pf.daysPerWeek}
          >
            {DAYS_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={days === n}
                className={`btn ${days === n ? 'btn-primary' : 'btn-solid'}`}
                style={{ paddingInline: 0 }}
                onClick={() => {
                  setDays(n);
                  setStatus(null);
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <button type="submit" className="btn btn-lg btn-primary btn-full">
          <Save size={18} /> {pf.save}
        </button>
        {status && (
          <div className="text-xs font-bold" role="status" style={{ color: 'var(--success)' }}>
            {status}
          </div>
        )}
      </form>

      {/* Meta de proteína calculada desde el peso */}
      <div className="glass-card stack-sm">
        <div className="row-between">
          <span className="font-bold">{pf.protein}</span>
          <span className="solid-metric-pill text-xs">
            {profile.proteinGoalMin}–{profile.proteinGoalMax} g
          </span>
        </div>
        <div className="text-xs text-muted">
          {pf.currentProtein(profile.proteinGoalMin, profile.proteinGoalMax)}
        </div>
        {proteinRange ? (
          <>
            <div className="glass-soft row-between" style={{ padding: '10px 12px', gap: 10 }}>
              <span className="text-sm">
                {pf.computedProtein(proteinRange.min, proteinRange.max)}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-glass btn-full"
              disabled={proteinAlreadyApplied}
              onClick={handleApplyProtein}
            >
              <Sparkles size={16} /> {pf.applyProtein}
            </button>
          </>
        ) : (
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            {pf.proteinNeedsWeight}
          </p>
        )}
      </div>

      {/* Respaldo */}
      <div className="glass-card stack-sm">
        <div className="font-bold">{pf.data}</div>
        <p className="text-xs text-secondary" style={{ margin: 0 }}>
          {t.backup.intro}
        </p>
        <button type="button" className="btn btn-primary btn-full" onClick={store.exportBackupJson}>
          <Download size={17} /> {t.backup.export}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => void handleFileImport(e)}
        />
        <button
          type="button"
          className="btn btn-glass btn-full"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={17} /> {t.backup.import}
        </button>
        {backupStatus && (
          <div
            className="glass-soft text-xs font-bold"
            role="status"
            style={{
              padding: '10px 12px',
              color: backupStatus.ok ? 'var(--success)' : 'var(--danger)',
            }}
          >
            {backupStatus.message}
          </div>
        )}
      </div>

      {onShowLanding && (
        <button type="button" className="btn btn-sm btn-glass btn-full" onClick={onShowLanding}>
          {pf.seeLanding}
        </button>
      )}
      </div>
      </div>
    </div>
  );
}
