import { useRef, useState } from 'react';
import { FileUp, Loader2, Plus, X } from 'lucide-react';
import type { AppLanguage } from '../types/gym';
import { getTodayISO } from '../utils/calculations';
import { STUDY_COPY } from './copy';
import { parseStudyFile, type StudyErrorCode, type StudyResult } from './studyApi';

interface StudyUploadProps {
  language: AppLanguage;
  /** false si es invitado o el servidor no tiene la clave: se muestra "Próximamente". */
  available: boolean;
  /** Invitado (sin cuenta): cambia el texto de por qué no está disponible. */
  guest?: boolean;
  /** Se llama solo al tocar "Guardar", con los valores revisados. */
  onSave: (study: StudyResult) => void;
  onCancel?: () => void;
}

interface Row {
  name: string;
  value: string;
}

interface Draft {
  date: string;
  weightKg: string;
  heightCm: string;
  bodyFatPct: string;
  muscleMassKg: string;
  perimeters: Row[];
  skinfolds: Row[];
  notes: string;
  confidence: StudyResult['confidence'];
}

const str = (n: number | undefined) => (n === undefined || n === null ? '' : String(n));

function toDraft(r: StudyResult): Draft {
  return {
    date: r.date ?? '',
    weightKg: str(r.weightKg),
    heightCm: str(r.heightCm),
    bodyFatPct: str(r.bodyFatPct),
    muscleMassKg: str(r.muscleMassKg),
    perimeters: (r.perimeters ?? []).map((p) => ({ name: p.name, value: String(p.cm) })),
    skinfolds: (r.skinfolds ?? []).map((p) => ({ name: p.name, value: String(p.mm) })),
    notes: r.notes ?? '',
    confidence: r.confidence,
  };
}

/** '' → undefined; número válido → número; si no, 'invalid'. */
function parseNum(raw: string): number | undefined | 'invalid' {
  const t = raw.trim().replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : 'invalid';
}

/**
 * Carga de un estudio antropométrico o médico: elegir archivo → Claude lo lee en el servidor →
 * formulario para revisar y corregir → "Guardar". El archivo nunca se guarda.
 */
export function StudyUpload({ language, available, guest, onSave, onCancel }: StudyUploadProps) {
  const c = STUDY_COPY[language];
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'review'>('idle');
  const [error, setError] = useState<
    StudyErrorCode | 'empty' | 'invalid' | 'range' | 'date' | null
  >(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  if (!available) {
    return (
      <div className="glass-soft stack-sm" style={{ padding: 14 }}>
        <div className="row-between">
          <span className="font-bold text-sm">{c.upload}</span>
          <span className="badge badge-butter">{c.soon}</span>
        </div>
        <button type="button" className="btn btn-lg btn-full btn-glass" disabled>
          <FileUp size={18} /> {c.pick}
        </button>
        <p className="text-xs text-muted" style={{ margin: 0 }}>
          {guest ? c.unavailableGuest : c.unavailable}
        </p>
      </div>
    );
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setPhase('loading');
    const out = await parseStudyFile(file);
    if (!out.ok) {
      setError(out.error);
      setPhase('idle');
      return;
    }
    const r = out.result;
    const hasAny =
      r.weightKg != null ||
      r.heightCm != null ||
      r.bodyFatPct != null ||
      r.muscleMassKg != null ||
      (r.perimeters?.length ?? 0) > 0 ||
      (r.skinfolds?.length ?? 0) > 0;
    if (!hasAny) {
      setError('empty');
      setPhase('idle');
      return;
    }
    setDraft(toDraft(r));
    setPhase('review');
  };

  const handleSave = () => {
    if (!draft) return;
    const nums = [draft.weightKg, draft.heightCm, draft.bodyFatPct, draft.muscleMassKg].map(parseNum);
    const per = draft.perimeters.filter((p) => p.name.trim() || p.value.trim());
    const sk = draft.skinfolds.filter((p) => p.name.trim() || p.value.trim());
    const perNums = per.map((p) => parseNum(p.value));
    const skNums = sk.map((p) => parseNum(p.value));
    if ([...nums, ...perNums, ...skNums].includes('invalid')) {
      setError('invalid');
      return;
    }
    const [weightKg, heightCm, bodyFatPct, muscleMassKg] = nums as (number | undefined)[];
    // Un punto mal leído (6,35 o 635 kg) arruina el gráfico y las comparaciones.
    const outside = (n: number | undefined, min: number, max: number) =>
      n !== undefined && (n < min || n > max);
    if (
      outside(weightKg, 30, 250) ||
      outside(heightCm, 120, 230) ||
      outside(bodyFatPct, 1, 75) ||
      outside(muscleMassKg, 5, 150)
    ) {
      setError('range');
      return;
    }
    if (draft.date > getTodayISO()) {
      setError('date');
      return;
    }
    const study: StudyResult = {
      confidence: draft.confidence,
      date: /^\d{4}-\d{2}-\d{2}$/.test(draft.date) ? draft.date : undefined,
      weightKg,
      heightCm,
      bodyFatPct,
      muscleMassKg,
      perimeters: per
        .map((p, i) => ({ name: p.name.trim(), cm: perNums[i] as number | undefined }))
        .filter((p): p is { name: string; cm: number } => Boolean(p.name) && p.cm !== undefined),
      skinfolds: sk
        .map((p, i) => ({ name: p.name.trim(), mm: skNums[i] as number | undefined }))
        .filter((p): p is { name: string; mm: number } => Boolean(p.name) && p.mm !== undefined),
      notes: draft.notes.trim() || undefined,
    };
    onSave(study);
    setDraft(null);
    setPhase('idle');
    setError(null);
  };

  const errorText =
    error === 'empty' || error === 'invalid' || error === 'range' || error === 'date'
      ? { empty: c.empty, invalid: c.invalid, range: c.range, date: c.futureDate }[error]
      : error
        ? c.errors[error]
        : null;

  if (phase === 'review' && draft) {
    const set = (patch: Partial<Draft>) => {
      setDraft({ ...draft, ...patch });
      setError(null);
    };
    const tone =
      draft.confidence === 'alta' ? 'badge-success' : draft.confidence === 'media' ? 'badge-warning' : 'badge-danger';
    const numberField = (label: string, key: 'weightKg' | 'heightCm' | 'bodyFatPct' | 'muscleMassKg') => (
      <label className="study-field">
        <span>{label}</span>
        <input
          className="input study-number"
          type="text"
          inputMode="decimal"
          value={draft[key]}
          onChange={(e) => set({ [key]: e.target.value } as Partial<Draft>)}
        />
      </label>
    );
    const rowsEditor = (kind: 'perimeters' | 'skinfolds', label: string) => (
      <div className="stack-xs">
        <span className="section-label" style={{ margin: 0 }}>
          {label}
        </span>
        {draft[kind].map((row, i) => (
          <div key={i} className="study-row">
            <input
              className="input"
              type="text"
              aria-label={`${label} ${i + 1}`}
              value={row.name}
              onChange={(e) =>
                set({ [kind]: draft[kind].map((r, j) => (j === i ? { ...r, name: e.target.value } : r)) })
              }
            />
            <input
              className="input study-number"
              type="text"
              inputMode="decimal"
              aria-label={`${row.name || label} ${i + 1}`}
              value={row.value}
              onChange={(e) =>
                set({ [kind]: draft[kind].map((r, j) => (j === i ? { ...r, value: e.target.value } : r)) })
              }
            />
            <button
              type="button"
              className="btn btn-sm btn-glass"
              style={{ minHeight: 44 }}
              aria-label={`${c.remove} ${row.name}`.trim()}
              onClick={() => set({ [kind]: draft[kind].filter((_, j) => j !== i) })}
            >
              <X size={15} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-sm btn-glass"
          onClick={() => set({ [kind]: [...draft[kind], { name: '', value: '' }] })}
        >
          <Plus size={14} /> {label}
        </button>
      </div>
    );

    return (
      <div className="stack-md">
        <div className="stack-xs">
          <div className="row-between">
            <span className="font-bold">{c.reviewTitle}</span>
            <span className={`badge ${tone}`}>{c.confidence[draft.confidence]}</span>
          </div>
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            {c.reviewHint}
          </p>
        </div>
        <label className="study-field">
          <span>{c.date}</span>
          <input className="input" type="date" max={getTodayISO()} value={draft.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
        <div className="grid-2">
          {numberField(c.weight, 'weightKg')}
          {numberField(c.height, 'heightCm')}
          {numberField(c.bodyFat, 'bodyFatPct')}
          {numberField(c.muscleMass, 'muscleMassKg')}
        </div>
        {rowsEditor('perimeters', c.perimeters)}
        {rowsEditor('skinfolds', c.skinfolds)}
        <label className="study-field">
          <span>{c.notes}</span>
          <textarea className="textarea" value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        {errorText && (
          <div className="text-xs" role="alert" style={{ color: 'var(--danger)' }}>
            {errorText}
          </div>
        )}
        <button type="button" className="btn btn-lg btn-full btn-primary" onClick={handleSave}>
          {c.save}
        </button>
        <button
          type="button"
          className="btn btn-full btn-glass"
          onClick={() => {
            setDraft(null);
            setPhase('idle');
            setError(null);
            onCancel?.();
          }}
        >
          {c.cancel}
        </button>
      </div>
    );
  }

  return (
    <div className="stack-sm">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/*"
        hidden
        onChange={(e) => void handleFile(e)}
      />
      <button
        type="button"
        className="btn btn-lg btn-full btn-primary"
        disabled={phase === 'loading'}
        onClick={() => inputRef.current?.click()}
      >
        {phase === 'loading' ? (
          <>
            <Loader2 size={18} className="auth-spin" /> {c.reading}
          </>
        ) : (
          <>
            <FileUp size={18} /> {error ? c.retry : c.pick}
          </>
        )}
      </button>
      <p className="text-xs text-muted" style={{ margin: 0 }}>
        {c.uploadHint}
      </p>
      {errorText && (
        <div className="text-xs" role="alert" style={{ color: 'var(--danger)' }}>
          {errorText}
        </div>
      )}
    </div>
  );
}
