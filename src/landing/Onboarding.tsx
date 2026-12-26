import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import type {
  AppLanguage,
  InjuryArea,
  OnboardingStepId,
  SplitPreference,
  TrainingExperience,
  TrainingGoal,
  UserProfile,
} from '../types/gym';
import { computeProteinRange } from '../utils/calculations';
import {
  ONBOARDING_STEPS,
  buildWeek,
  countKinds,
  firstPendingStep,
  recommendSplit,
  routineIdForSplit,
  type DayKind,
} from '../onboarding/plan';
import { WeekStrip } from '../onboarding/WeekStrip';
import { useBackToClose } from '../hooks/useBackToClose';
import { StudyUpload } from '../studies/StudyUpload';
import { STUDY_COPY } from '../studies/copy';
import type { StudyResult } from '../studies/studyApi';
import { COPY } from './copy';
import './landing.css';

interface OnboardingProps {
  language: AppLanguage;
  profile: UserProfile;
  /** 'first' = cuenta nueva; 'resume' = retoma desde "Completá tu perfil". */
  mode: 'first' | 'resume';
  /** Paso inicial; por defecto, el primero sin responder. */
  startAt?: OnboardingStepId;
  /** Lectura de estudios con Claude disponible (con cuenta y clave en el servidor). */
  studyAvailable: boolean;
  guest: boolean;
  routines: { id: string; name: string }[];
  /** Volver desde el primer paso (en 'first' sale a la landing). */
  onBack: () => void;
  /** Guarda cada respuesta apenas se da, así "Seguir más tarde" no pierde nada. */
  onPatch: (patch: Partial<UserProfile>) => void;
  /** Anota el peso como medición de hoy en Cuerpo. */
  onLogWeight: (weightKg: number) => void;
  /** Guarda un estudio ya revisado (medición + talla/peso). */
  onSaveStudy: (study: StudyResult) => void;
  /** "Seguir más tarde": entra a la app con el onboarding pendiente. */
  onLater: () => void;
  /** Terminó: guarda la división elegida. */
  onFinish: (split: SplitPreference) => void;
}

const EXPERIENCES: TrainingExperience[] = ['training', 'beginner', 'returning'];
const GOALS: TrainingGoal[] = ['gain_muscle', 'lose_fat', 'strength', 'health', 'maintain'];
const INJURIES: InjuryArea[] = ['rodilla', 'hombro', 'espalda_baja', 'cuello', 'muneca', 'otra'];
const QUICK_DAYS = [3, 5, 7];
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

function parseOptionalNumber(raw: string): number | null | 'invalid' {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : 'invalid';
}

/**
 * Onboarding de cuentas nuevas: una pregunta por pantalla, botones grandes y "Seguir más tarde"
 * en todos los pasos. Termina con una recomendación general de cómo dividir la semana.
 */
export function Onboarding({
  language,
  profile,
  mode,
  startAt,
  studyAvailable,
  guest,
  routines,
  onBack,
  onPatch,
  onLogWeight,
  onSaveStudy,
  onLater,
  onFinish,
}: OnboardingProps) {
  const t = COPY[language].onboarding;
  const [step, setStep] = useState<OnboardingStepId>(() => startAt ?? firstPendingStep(profile));
  const stepIndex = ONBOARDING_STEPS.indexOf(step);
  const total = ONBOARDING_STEPS.length;

  const [name, setName] = useState(profile.name ?? '');
  const [showAllDays, setShowAllDays] = useState(
    profile.trainingDaysPerWeek != null && !QUICK_DAYS.includes(profile.trainingDaysPerWeek)
  );
  const [injuries, setInjuries] = useState<InjuryArea[] | null>(profile.injuries ?? null);
  const [injuriesNote, setInjuriesNote] = useState(profile.injuriesNote ?? '');
  const [injuriesDirty, setInjuriesDirty] = useState(false);
  const [measureView, setMeasureView] = useState<'choose' | 'manual' | 'study'>('choose');
  const [weight, setWeight] = useState(profile.weightKg ? String(profile.weightKg) : '');
  const [height, setHeight] = useState(profile.heightCm ? String(profile.heightCm) : '');
  const [errors, setErrors] = useState<{ weight?: string; height?: string }>({});

  const recommendation = useMemo(
    () =>
      recommendSplit({
        days: profile.trainingDaysPerWeek,
        experience: profile.experience,
        goal: profile.goal,
        injuries: profile.injuries,
      }),
    [profile.trainingDaysPerWeek, profile.experience, profile.goal, profile.injuries]
  );
  const [split, setSplit] = useState<SplitPreference | null>(profile.splitPreference ?? null);
  const chosenSplit = split ?? recommendation.recommended;

  // Al cambiar de pregunta el foco va al título: el botón que lo tenía ya no existe.
  const cardRef = useRef<HTMLDivElement | null>(null);
  const viewKey = `${step}-${measureView}`;
  const shownView = useRef(viewKey);
  useEffect(() => {
    if (shownView.current === viewKey) return;
    shownView.current = viewKey;
    cardRef.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [viewKey]);

  useEffect(() => {
    window.scrollTo?.({ top: 0 });
  }, []);

  const goTo = (s: OnboardingStepId) => {
    setStep(s);
    setErrors({});
    window.scrollTo?.({ top: 0 });
  };
  const next = () => {
    const nextStep = ONBOARDING_STEPS[stepIndex + 1];
    if (nextStep) goTo(nextStep);
  };
  const back = () => {
    if (step === 'measures' && measureView !== 'choose') {
      setMeasureView('choose');
      return;
    }
    if (stepIndex === 0) {
      if (mode === 'resume') onLater();
      else onBack();
      return;
    }
    goTo(ONBOARDING_STEPS[stepIndex - 1]);
  };
  // El "atrás" del teléfono vuelve a la pregunta anterior en vez de salir de la app.
  useBackToClose(mode === 'resume' || stepIndex > 0, back);

  const injuriesPatch = (): Partial<UserProfile> | null => {
    if (!injuries) return null;
    return {
      injuries,
      injuriesNote: injuries.includes('otra') && injuriesNote.trim() ? injuriesNote.trim() : undefined,
    };
  };

  /** Guarda lo que está a medio responder y entra a la app. */
  const handleLater = () => {
    const patch: Partial<UserProfile> = {};
    if (name.trim() && name.trim() !== profile.name) patch.name = name.trim();
    if (injuriesDirty) Object.assign(patch, injuriesPatch() ?? {});
    if (Object.keys(patch).length > 0) onPatch(patch);
    if (step === 'measures' && measureView === 'manual') {
      const m = readMeasures();
      // Los campos vienen precargados: solo cuenta lo que cambió.
      const changed =
        (typeof m.w === 'number' && m.w !== profile.weightKg) ||
        (typeof m.h === 'number' && m.h !== profile.heightCm);
      if (changed && !m.errors.weight && !m.errors.height) saveMeasures(m.w, m.h);
    }
    window.scrollTo?.({ top: 0 });
    onLater();
  };

  const pickExperience = (experience: TrainingExperience) => {
    const patch: Partial<UserProfile> = { experience };
    if (name.trim()) patch.name = name.trim();
    onPatch(patch);
    next();
  };

  const pickDays = (n: number) => {
    onPatch({ trainingDaysPerWeek: n });
    setSplit(null);
    next();
  };

  const pickGoal = (goal: TrainingGoal) => {
    onPatch({ goal });
    setSplit(null);
    next();
  };

  const toggleInjury = (area: InjuryArea | 'none') => {
    setInjuriesDirty(true);
    if (area === 'none') {
      setInjuries([]);
      return;
    }
    const current = injuries ?? [];
    setInjuries(current.includes(area) ? current.filter((a) => a !== area) : [...current, area]);
  };

  const confirmInjuries = () => {
    const patch = injuriesPatch();
    if (!patch) return;
    onPatch(patch);
    setInjuriesDirty(false);
    next();
  };

  const readMeasures = () => {
    const w = parseOptionalNumber(weight);
    let h = parseOptionalNumber(height);
    // "1,75": la talla en metros se pasa a centímetros.
    if (typeof h === 'number' && h >= 1.2 && h <= 2.3) h = Math.round(h * 100);
    const found: { weight?: string; height?: string } = {};
    if (w === 'invalid' || (w !== null && (w < 30 || w > 250))) found.weight = t.measures.errWeight;
    if (h === 'invalid' || (h !== null && (h < 120 || h > 230))) found.height = t.measures.errHeight;
    return { w, h, errors: found };
  };

  const saveMeasures = (w: number | null | 'invalid', h: number | null | 'invalid') => {
    const patch: Partial<UserProfile> = { measuresChoice: 'manual' };
    if (typeof w === 'number') {
      const protein = computeProteinRange(w);
      patch.proteinGoalMin = protein.min;
      patch.proteinGoalMax = protein.max;
    }
    if (typeof h === 'number') {
      patch.heightCm = h;
      patch.heightToConfirm = false;
    }
    if (typeof w !== 'number' && typeof h !== 'number') {
      // Sin datos es lo mismo que "después".
      patch.measuresChoice = 'later';
    }
    onPatch(patch);
    // El peso que ya estaba guardado no se anota otra vez como medición de hoy.
    if (typeof w === 'number' && w !== profile.weightKg) onLogWeight(w);
  };

  const saveManualMeasures = (event: React.FormEvent) => {
    event.preventDefault();
    const m = readMeasures();
    setErrors(m.errors);
    if (m.errors.weight || m.errors.height) return;
    saveMeasures(m.w, m.h);
    setMeasureView('choose');
    next();
  };

  const typedWeight = parseOptionalNumber(weight);
  const proteinPreview =
    typeof typedWeight === 'number' && typedWeight >= 30 && typedWeight <= 250
      ? computeProteinRange(typedWeight)
      : null;

  const progressPct = Math.round(((stepIndex + 1) / total) * 100);

  return (
    <main className="landing onboarding">
      <div className="glass-card onboarding-card" ref={cardRef}>
        <div className="stack-sm">
          <div className="row-between">
            <button type="button" className="btn btn-sm btn-glass" onClick={back}>
              <ArrowLeft size={16} /> {t.back}
            </button>
            <span className="text-xs text-muted" aria-live="polite">
              {t.stepOf(stepIndex + 1, total)}
            </span>
          </div>
          <div
            className="bar-track"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={stepIndex + 1}
            aria-label={t.stepOf(stepIndex + 1, total)}
          >
            <div className="bar-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {step === 'experience' && (
          <>
            <label className="onboarding-field">
              <span>
                {t.name} <em>· {t.optional}</em>
              </span>
              <input
                className="input"
                type="text"
                autoComplete="given-name"
                enterKeyHint="done"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  // Enter cierra el teclado: las opciones quedan debajo.
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
            </label>
            <StepTitle title={t.experience.title} subtitle={t.experience.subtitle} />
            <div className="stack-sm">
              {EXPERIENCES.map((x) => (
                <OptionButton
                  key={x}
                  selected={profile.experience === x}
                  onClick={() => pickExperience(x)}
                >
                  {t.experience.options[x]}
                </OptionButton>
              ))}
            </div>
          </>
        )}

        {step === 'days' && (
          <>
            <StepTitle title={t.days.title} subtitle={t.days.subtitle} />
            <div className="grid-3">
              {QUICK_DAYS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={profile.trainingDaysPerWeek === n}
                  className={`btn btn-lg onboarding-day ${profile.trainingDaysPerWeek === n ? 'btn-primary' : 'btn-solid'}`}
                  onClick={() => pickDays(n)}
                >
                  <span className="onboarding-day-number">{n}</span>
                  <span className="onboarding-day-unit">{t.days.perWeek(n)}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-expanded={showAllDays}
              className={`btn btn-lg btn-full ${showAllDays ? 'btn-soft' : 'btn-glass'}`}
              onClick={() => setShowAllDays((v) => !v)}
            >
              {t.days.other}
            </button>
            {showAllDays && (
              <div className="stack-xs">
                <span className="text-xs text-muted">{t.days.otherHint}</span>
                <div className="onboarding-days-all">
                  {ALL_DAYS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={profile.trainingDaysPerWeek === n}
                      aria-label={t.days.perWeek(n)}
                      className={`btn btn-lg ${profile.trainingDaysPerWeek === n ? 'btn-primary' : 'btn-solid'}`}
                      onClick={() => pickDays(n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {step === 'goal' && (
          <>
            <StepTitle title={t.goal.title} subtitle={t.goal.subtitle} />
            <div className="stack-sm">
              {GOALS.map((g) => (
                <OptionButton key={g} selected={profile.goal === g} onClick={() => pickGoal(g)}>
                  {t.goal.options[g]}
                </OptionButton>
              ))}
            </div>
          </>
        )}

        {step === 'injuries' && (
          <>
            <StepTitle title={t.injuries.title} subtitle={t.injuries.subtitle} />
            <div className="grid-2">
              {INJURIES.map((area) => {
                const on = injuries?.includes(area) ?? false;
                return (
                  <button
                    key={area}
                    type="button"
                    aria-pressed={on}
                    className={`btn btn-lg onboarding-injury ${on ? 'btn-primary' : 'btn-solid'}`}
                    onClick={() => toggleInjury(area)}
                  >
                    {on && <Check size={16} />} {t.injuries.options[area]}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-pressed={injuries?.length === 0}
              className={`btn btn-lg btn-full ${injuries?.length === 0 ? 'btn-primary' : 'btn-solid'}`}
              onClick={() => toggleInjury('none')}
            >
              {injuries?.length === 0 && <Check size={16} />} {t.injuries.none}
            </button>
            {injuries?.includes('otra') && (
              <input
                className="input"
                type="text"
                maxLength={120}
                aria-label={t.injuries.notePlaceholder}
                placeholder={t.injuries.notePlaceholder}
                value={injuriesNote}
                onChange={(e) => {
                  setInjuriesNote(e.target.value);
                  setInjuriesDirty(true);
                }}
              />
            )}
            <button
              type="button"
              className="btn btn-lg btn-full btn-primary"
              disabled={!injuries}
              onClick={confirmInjuries}
            >
              {t.next}
            </button>
          </>
        )}

        {step === 'measures' && measureView === 'choose' && (
          <>
            <StepTitle title={t.measures.title} subtitle={t.measures.subtitle} />
            <div className="stack-sm">
              <button
                type="button"
                className="btn btn-lg btn-full btn-solid onboarding-option"
                disabled={!studyAvailable}
                onClick={() => setMeasureView('study')}
              >
                <span>{t.measures.study}</span>
                {!studyAvailable && (
                  <span className="badge badge-butter">{STUDY_COPY[language].soon}</span>
                )}
              </button>
              {!studyAvailable && (
                <p className="text-xs text-muted" style={{ margin: 0 }}>
                  {guest ? STUDY_COPY[language].unavailableGuest : STUDY_COPY[language].unavailable}
                </p>
              )}
              <OptionButton
                selected={profile.measuresChoice === 'manual'}
                onClick={() => setMeasureView('manual')}
              >
                {t.measures.manual}
              </OptionButton>
              <OptionButton
                selected={profile.measuresChoice === 'later'}
                onClick={() => {
                  onPatch({ measuresChoice: 'later' });
                  next();
                }}
              >
                {t.measures.later}
              </OptionButton>
            </div>
          </>
        )}

        {step === 'measures' && measureView === 'study' && (
          <>
            <StepTitle title={t.measures.study} />
            <StudyUpload
              language={language}
              available={studyAvailable}
              guest={guest}
              onSave={(study) => {
                onSaveStudy(study);
                onPatch({ measuresChoice: 'study' });
                setMeasureView('choose');
                next();
              }}
              onCancel={() => setMeasureView('choose')}
            />
          </>
        )}

        {step === 'measures' && measureView === 'manual' && (
          <form className="stack-md" onSubmit={saveManualMeasures} noValidate>
            <StepTitle title={t.measures.manual} subtitle={t.measures.subtitle} />
            <div className="grid-2">
              <label className="onboarding-field">
                <span>{t.measures.weight}</span>
                <input
                  className="input study-number"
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
                <span>{t.measures.height}</span>
                <input
                  className="input study-number"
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
                {errors.weight && <div>{errors.weight}</div>}
                {errors.height && <div>{errors.height}</div>}
              </div>
            )}
            {proteinPreview && (
              <div className="onboarding-hint" aria-live="polite">
                {t.measures.proteinPreview(proteinPreview.min, proteinPreview.max)}
              </div>
            )}
            <button type="submit" className="btn btn-lg btn-full btn-primary">
              {t.measures.save}
            </button>
          </form>
        )}

        {step === 'split' && (
          <PlanStep
            language={language}
            recommended={recommendation.recommended}
            options={[
              // La división ya guardada puede no estar entre las sugeridas para estos días.
              ...new Set([recommendation.recommended, ...recommendation.alternatives, chosenSplit]),
            ]}
            reason={t.plan.reasons[recommendation.reason]}
            notes={recommendation.notes.map((n) =>
              n === 'injuries'
                ? t.plan.notes.injuries(
                    (profile.injuries ?? [])
                      .map((a) =>
                        a === 'otra'
                          ? profile.injuriesNote?.trim() || t.injuries.otherArea
                          : t.injuries.options[a].toLowerCase()
                      )
                      .join(', ')
                  )
                : t.plan.notes[n]
            )}
            days={recommendation.days}
            chosen={chosenSplit}
            onChoose={setSplit}
            routines={routines}
            onFinish={() => {
              window.scrollTo?.({ top: 0 });
              onFinish(chosenSplit);
            }}
          />
        )}

        <button type="button" className="btn btn-full btn-glass" onClick={handleLater}>
          {t.later}
        </button>
      </div>
    </main>
  );
}

function StepTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <h1 tabIndex={-1}>{title}</h1>
      {subtitle && <p className="landing-lead">{subtitle}</p>}
    </div>
  );
}

function OptionButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`btn btn-lg btn-full onboarding-option ${selected ? 'btn-primary' : 'btn-solid'}`}
      onClick={onClick}
    >
      <span>{children}</span>
      {selected && <Check size={18} />}
    </button>
  );
}

function PlanStep({
  language,
  recommended,
  options,
  reason,
  notes,
  days,
  chosen,
  onChoose,
  routines,
  onFinish,
}: {
  language: AppLanguage;
  recommended: SplitPreference;
  options: SplitPreference[];
  reason: string;
  notes: string[];
  days: number;
  chosen: SplitPreference;
  onChoose: (s: SplitPreference) => void;
  routines: { id: string; name: string }[];
  onFinish: () => void;
}) {
  const p = COPY[language].onboarding.plan;
  const week = buildWeek(chosen, days);
  const counts = countKinds(week);
  const routineId = routineIdForSplit(chosen);
  const routine = routineId ? routines.find((r) => r.id === routineId) : undefined;
  const order: DayKind[] = ['full', 'upper', 'lower', 'push', 'pull', 'legs', 'light'];

  return (
    <>
      <div>
        <h1 tabIndex={-1}>{p.title}</h1>
        <p className="landing-lead">{p.subtitle(days)}</p>
      </div>

      <div className="glass-soft stack-sm" style={{ padding: 14 }}>
        <div className="row-between">
          <span className="font-bold">{p.splits[chosen]}</span>
          {chosen === recommended && <span className="badge badge-info">{p.recommended}</span>}
        </div>
        <WeekStrip week={week} language={language} />
        <p className="text-sm" style={{ margin: 0 }}>
          {chosen === recommended ? reason : p.splitAbout[chosen]}
        </p>
      </div>

      <div className="stack-xs">
        <span className="section-label" style={{ margin: 0 }}>
          {p.workTitle}
        </span>
        <ul className="onboarding-worklist">
          {order
            .filter((k) => counts[k])
            .map((k) => (
              <li key={k}>
                <strong>{p.kinds[k]}</strong> · {p.times(counts[k] ?? 0)}
                {p.kindDetail[k] ? <span className="text-muted"> · {p.kindDetail[k]}</span> : null}
              </li>
            ))}
        </ul>
      </div>

      {options.length > 1 && (
        <div className="stack-xs">
          <span className="section-label" style={{ margin: 0 }}>
            {p.alternatives}
          </span>
          <div className="chip-row">
            {options.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={chosen === s}
                className={`chip onboarding-chip ${chosen === s ? 'active' : ''}`}
                onClick={() => onChoose(s)}
              >
                {p.splits[s]}
              </button>
            ))}
          </div>
        </div>
      )}

      {notes.length > 0 && (
        <ul className="onboarding-notes">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}

      <p className="panel-note" style={{ margin: 0 }}>
        {p.disclaimer}
      </p>
      <p className="text-xs text-muted" style={{ margin: 0 }}>
        {routine ? p.routineNote(routine.name) : p.noRoutineNote}
      </p>

      <button type="button" className="btn btn-lg btn-full btn-primary" onClick={onFinish}>
        {p.choose}
      </button>
    </>
  );
}
