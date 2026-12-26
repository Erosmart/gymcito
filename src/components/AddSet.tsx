import { useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { englishName, searchExercises } from '../data/exerciseSearch';
import { APP_COPY } from '../i18n/appCopy';
import type { AppLanguage, Exercise, LoggedSet, RirOption } from '../types/gym';
import { RIR_OPTIONS } from '../utils/calculations';

/** Solo lo que puede ser un número: "80 kg" queda en "80". */
const digits = (text: string) => text.replace(/[^\d.,]/g, '');

const parse = (text: string): number | null => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() === '' || !Number.isFinite(n) || n < 0 ? null : n;
};

interface AddSetFormProps {
  language: AppLanguage;
  exercise: Exercise;
  /** Última serie conocida del ejercicio: de ahí salen el peso y las repeticiones iniciales. */
  last?: LoggedSet;
  /** Hora con la que se guarda (la de la sesión, no la de ahora). */
  timestamp: string;
  onAdd: (set: Omit<LoggedSet, 'id' | 'setNumber'>) => void;
  onCancel: () => void;
}

/** Agrega una serie que faltó a una sesión ya terminada. Para corregir o borrar: SetEditor. */
export function AddSetForm({ language, exercise, last, timestamp, onAdd, onCancel }: AddSetFormProps) {
  const t = APP_COPY[language];
  const c = t.setEditor;
  const pr = t.progreso;
  const isTime = exercise.measureType === 'time';
  const isBodyweight = exercise.equipment === 'peso_corporal';
  const show = (n: number) => (language === 'es' ? String(n).replace('.', ',') : String(n));
  const startWeight = last?.weightKg ?? (isBodyweight && !isTime ? 0 : null);
  const [weight, setWeight] = useState(startWeight === null ? '' : show(startWeight));
  const [amount, setAmount] = useState(String((isTime ? last?.durationSec : last?.reps) ?? ''));
  const [rir, setRir] = useState<RirOption | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    formRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  const smallStep = exercise.equipment === 'mancuernas' && (parse(weight) ?? 0) < 10 ? 1 : 2.5;
  const stepWeight = (delta: number) =>
    setWeight(show(Math.min(600, Math.max(0, Math.round(((parse(weight) ?? 0) + delta) * 4) / 4))));
  const amountStep = isTime ? 5 : 1;
  const stepAmount = (delta: number) =>
    setAmount(String(Math.max(amountStep, Math.round(parse(amount) ?? 0) + delta)));

  const typedAmount = Math.round(parse(amount) ?? 0);
  const badWeight = weight.trim() !== '' && parse(weight) === null;
  const value = typedAmount >= 1 && !badWeight ? Math.min(isTime ? 3600 : 200, typedAmount) : null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (value === null) return;
    const w = parse(weight);
    const weightKg =
      w === null ? (isBodyweight && !isTime ? 0 : null) : Math.min(600, Math.round(w * 4) / 4);
    onAdd({
      exerciseId: exercise.id,
      weightKg,
      reps: isTime ? null : value,
      durationSec: isTime ? value : null,
      rir,
      fatigue: null,
      timestamp,
      // Sin peso queda "a confirmar", igual que al corregir una serie.
      toConfirm: weightKg === null && !isTime,
    });
  };

  const stepButton = (label: string, aria: string, onClick: () => void) => (
    <button type="button" className="btn btn-solid" style={{ padding: 0 }} aria-label={aria} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <form
      ref={formRef}
      className="stack-md set-editor"
      aria-label={pr.addSetTo(exercise.name)}
      onSubmit={submit}
      noValidate
    >
      <div className="font-bold text-sm">{pr.addSetTo(exercise.name)}</div>
      <div className="stack-xs">
        <div className="section-label" style={{ margin: 0 }}>{t.hoy.weight}</div>
        <div className="weight-stepper-grid">
          {stepButton('-5', c.less(5), () => stepWeight(-5))}
          {stepButton(`-${show(smallStep)}`, c.less(smallStep), () => stepWeight(-smallStep))}
          <label className="solid-metric-box">
            <input
              className="set-editor-input"
              inputMode="decimal"
              aria-label={t.common.weightKgPlaceholder}
              placeholder="?"
              value={weight}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setWeight(digits(e.target.value))}
            />
            <span className="solid-unit">kg</span>
          </label>
          {stepButton(`+${show(smallStep)}`, c.more(smallStep), () => stepWeight(smallStep))}
          {stepButton('+5', c.more(5), () => stepWeight(5))}
        </div>
      </div>

      <div className="stack-xs">
        <div className="section-label" style={{ margin: 0 }}>
          {isTime
            ? t.hoy.timeSeconds
            : exercise.measureType === 'reps_per_side'
              ? t.hoy.repsPerSide
              : t.hoy.reps}
        </div>
        <div className="amount-stepper-grid">
          {stepButton(isTime ? '-5' : '−', c.less(amountStep), () => stepAmount(-amountStep))}
          <label className="solid-metric-box">
            <input
              className="set-editor-input"
              inputMode="numeric"
              aria-label={isTime ? t.common.seconds : t.common.reps}
              placeholder="?"
              value={amount}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setAmount(digits(e.target.value))}
            />
            <span className="solid-unit">{isTime ? t.hoy.unitSeconds : t.hoy.unitReps}</span>
          </label>
          {stepButton(isTime ? '+5' : '+', c.more(amountStep), () => stepAmount(amountStep))}
        </div>
      </div>

      <div className="stack-xs">
        <div className="section-label" style={{ margin: 0 }}>{t.hoy.rirQuestion}</div>
        <div className="chip-row">
          {RIR_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`chip ${rir === opt.value ? 'active' : ''}`}
              aria-pressed={rir === opt.value}
              onClick={() => setRir(rir === opt.value ? null : opt.value)}
            >
              {t.rir[opt.value].label}
            </button>
          ))}
        </div>
      </div>

      <div className="set-editor-actions">
        <button type="button" className="btn btn-lg btn-glass" onClick={onCancel}>
          {pr.cancel}
        </button>
        <button type="submit" className="btn btn-lg btn-primary" disabled={value === null}>
          <Check size={18} /> {pr.addSet}
        </button>
      </div>
    </form>
  );
}

interface ExercisePickerProps {
  language: AppLanguage;
  exercises: Exercise[];
  onPick: (exerciseId: string) => void;
  onCancel: () => void;
}

/** Buscador del catálogo para sumar un ejercicio a una sesión terminada. */
export function ExercisePicker({ language, exercises, onPick, onCancel }: ExercisePickerProps) {
  const t = APP_COPY[language];
  const [query, setQuery] = useState('');
  const found = useMemo(() => searchExercises(exercises, query), [exercises, query]);

  return (
    <div className="stack-xs">
      <div className="font-bold text-sm">{t.progreso.pickExercise}</div>
      <input
        className="input"
        type="search"
        aria-label={t.ejercicios.searchPlaceholder}
        placeholder={t.ejercicios.searchPlaceholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="stack-xs" style={{ maxHeight: 260, overflowY: 'auto' }}>
        {found.map((ex) => (
          <button
            key={ex.id}
            type="button"
            className="glass-soft"
            style={{ padding: '10px 12px', textAlign: 'left', flexShrink: 0 }}
            onClick={() => onPick(ex.id)}
          >
            <div className="font-bold text-sm">{ex.name}</div>
            <div className="text-xs text-muted">
              {[englishName(ex, language), t.muscles[ex.primaryMuscle]].filter(Boolean).join(' · ')}
            </div>
          </button>
        ))}
        {found.length === 0 && (
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            {t.ejercicios.noResults}
          </p>
        )}
      </div>
      <button type="button" className="btn btn-glass btn-full" onClick={onCancel}>
        {t.progreso.cancel}
      </button>
    </div>
  );
}
