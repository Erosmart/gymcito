import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { APP_COPY } from '../i18n/appCopy';
import type { AppLanguage, Exercise, FatigueType, LoggedSet, RirOption, SessionBlock } from '../types/gym';
import type { GymStore } from '../store/useGymStore';
import { FATIGUE_OPTIONS, RIR_OPTIONS } from '../utils/calculations';

interface SetEditorProps {
  store: GymStore;
  language: AppLanguage;
  sessionId: string;
  block: SessionBlock;
  set: LoggedSet;
  exercise?: Exercise;
  onDone: () => void;
}

/** Solo lo que puede ser un número: "80 kg" queda en "80". */
const digits = (text: string) => text.replace(/[^\d.,]/g, '');

const parse = (text: string): number | null => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() === '' || !Number.isFinite(n) || n < 0 ? null : n;
};

/**
 * Corrige una serie ya guardada (de la sesión en curso o de una anterior): peso, repeticiones o
 * segundos, cómo salió, molestia y el esfuerzo del ejercicio. También la borra.
 */
export function SetEditor({ store, language, sessionId, block, set, exercise, onDone }: SetEditorProps) {
  const t = APP_COPY[language];
  const c = t.setEditor;
  const isTime = exercise?.measureType === 'time';
  const show = (n: number) => (language === 'es' ? String(n).replace('.', ',') : String(n));
  const [weight, setWeight] = useState(set.weightKg === null ? '' : show(set.weightKg));
  const [amount, setAmount] = useState(String((isTime ? set.durationSec : set.reps) ?? ''));
  const [rir, setRir] = useState<RirOption | null>(set.rir);
  const [fatigue, setFatigue] = useState<FatigueType | null>(set.fatigue);
  const [effort, setEffort] = useState<number | null>(block.effort ?? null);
  const [askDelete, setAskDelete] = useState(false);

  const smallStep = exercise?.equipment === 'mancuernas' && (parse(weight) ?? 0) < 10 ? 1 : 2.5;
  const stepWeight = (delta: number) =>
    setWeight(show(Math.min(600, Math.max(0, Math.round(((parse(weight) ?? 0) + delta) * 4) / 4))));
  const amountStep = isTime ? 5 : 1;
  const stepAmount = (delta: number) =>
    setAmount(String(Math.max(amountStep, Math.round(parse(amount) ?? 0) + delta)));

  // Algo escrito que no es un número ("22,,5") no se guarda como dato faltante.
  const invalid = [weight, amount].some((v) => v.trim() !== '' && parse(v) === null);

  const save = () => {
    const w = parse(weight);
    const n = parse(amount);
    const weightKg = w === null ? null : Math.min(600, Math.round(w * 4) / 4);
    const value = n === null ? null : Math.min(isTime ? 3600 : 200, Math.round(n));
    // Si todavía falta un dato, sigue "a confirmar".
    const incomplete =
      value === null || (weightKg === null && !isTime && exercise?.equipment !== 'peso_corporal');
    store.updateLoggedSet(sessionId, set.id, {
      weightKg,
      ...(isTime ? { durationSec: value } : { reps: value }),
      rir,
      fatigue,
      toConfirm: incomplete,
      toConfirmReason: incomplete ? set.toConfirmReason : undefined,
    });
    if (effort !== (block.effort ?? null)) {
      store.rateBlock(sessionId, block.id, { effort, enjoyment: block.enjoyment ?? null });
    }
    onDone();
  };

  const stepButton = (label: string, aria: string, onClick: () => void) => (
    <button type="button" className="btn btn-solid" style={{ padding: 0 }} aria-label={aria} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <div className="stack-md set-editor">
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
            : exercise?.measureType === 'reps_per_side'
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
              onClick={() => setRir(opt.value)}
            >
              {t.rir[opt.value].label}
            </button>
          ))}
        </div>
      </div>

      <div className="stack-xs">
        <div className="section-label" style={{ margin: 0 }}>{t.hoy.fatigueQuestion}</div>
        <div className="chip-row">
          {FATIGUE_OPTIONS.map((opt) => {
            const active = (fatigue ?? 'none') === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`chip ${active ? (opt.isWarning ? 'tone-danger' : 'active') : ''}`}
                aria-pressed={active}
                onClick={() => setFatigue(opt.value)}
              >
                {t.fatigue[opt.value]}
              </button>
            );
          })}
        </div>
      </div>

      {block.completedAt && (
        <div className="stack-xs">
          <div className="section-label" style={{ margin: 0 }}>{c.effort}</div>
          <div className="grid-5">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <button
                key={n}
                type="button"
                className={`btn ${effort === n ? 'btn-primary' : 'btn-solid'}`}
                aria-label={`${c.effort}: ${n}`}
                aria-pressed={effort === n}
                onClick={() => setEffort(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="set-editor-actions">
        {askDelete ? (
          <button
            type="button"
            className="btn btn-lg btn-danger"
            onClick={() => {
              store.removeLoggedSet(sessionId, set.id);
              onDone();
            }}
          >
            <Trash2 size={18} /> {c.confirmDelete}
          </button>
        ) : (
          <button type="button" className="btn btn-lg btn-glass" onClick={() => setAskDelete(true)}>
            <Trash2 size={18} /> {c.delete}
          </button>
        )}
        <button type="button" className="btn btn-lg btn-primary" disabled={invalid} onClick={save}>
          <Check size={18} /> {c.save}
        </button>
      </div>
    </div>
  );
}
