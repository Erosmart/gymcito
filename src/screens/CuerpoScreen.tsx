import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  FileUp,
  ChevronDown,
  ChevronUp,
  Info,
  Plus,
  Ruler,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { useBackToClose } from '../hooks/useBackToClose';
import { MiniChart } from '../components/MiniChart';
import { MEASUREMENT_PROTOCOL } from '../data/seedData';
import { APP_COPY, detectLanguage } from '../i18n/appCopy';
import type { GymStore } from '../store/useGymStore';
import { StudyUpload } from '../studies/StudyUpload';
import { STUDY_COPY } from '../studies/copy';
import { saveStudy } from '../studies/saveStudy';
import type { AppLanguage, BodyMeasurement, BodyPhoto } from '../types/gym';
import {
  formatDateShort,
  formatNumber,
  getTodayISO,
  getWeeklyWeightAverage,
  uid,
} from '../utils/calculations';

interface CuerpoScreenProps {
  store: GymStore;
  language?: AppLanguage;
  /** Lectura de estudios con Claude disponible (cuenta + clave en el servidor). */
  studyAvailable?: boolean;
  guest?: boolean;
}

/** Primer número de un texto de referencia ("70 kg", "63,3 kg") o undefined si no hay. */
function parseReferenceKg(ref: string | undefined): number | undefined {
  const match = ref?.match(/\d+(?:[.,]\d+)?/);
  if (!match) return undefined;
  const n = Number(match[0].replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

type PerimeterKey =
  | 'brazoRelajado'
  | 'brazoTension'
  | 'cintura'
  | 'cadera'
  | 'musloMaximo'
  | 'musloMedio'
  | 'pantorrilla';

const PERIMETER_KEYS: PerimeterKey[] = [
  'brazoRelajado',
  'brazoTension',
  'cintura',
  'cadera',
  'musloMaximo',
  'musloMedio',
  'pantorrilla',
];

const NO_PERIMETERS: Record<PerimeterKey, string> = {
  brazoRelajado: '',
  brazoTension: '',
  cintura: '',
  cadera: '',
  musloMaximo: '',
  musloMedio: '',
  pantorrilla: '',
};

/** Las fotos hacen pesado el registro: primero las últimas y el resto a pedido. */
const LOG_LIMIT = 6;

/** '' → null; número con coma o punto → número; si no, 'invalid'. */
function parseOpt(raw: string): number | null | 'invalid' {
  const clean = raw.trim().replace(',', '.');
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 'invalid';
}

/** ¿Entra esto en localStorage? Si se llena, deja de guardarse todo lo demás. */
function hasRoomFor(text: string): boolean {
  const key = 'gymcito_photo_probe';
  try {
    localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  } finally {
    localStorage.removeItem(key);
  }
}

/** Achica la foto. Si el navegador no la puede abrir, falla: el original pesaría demasiado. */
function compressImageFile(file: File, maxDim = 960, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_error'));
    reader.onload = () => {
      const rawUrl = String(reader.result ?? '');
      const img = new Image();
      img.onerror = () => reject(new Error('decode_error'));
      img.onload = () => {
        try {
          const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * ratio));
          const h = Math.max(1, Math.round(img.height * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('canvas_error'));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          reject(new Error('canvas_error'));
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function CuerpoScreen({ store, language, studyAvailable = false, guest = true }: CuerpoScreenProps) {
  const { state } = store;
  const lang = language ?? detectLanguage(state.profile.language);
  const t = APP_COPY[lang];
  const cu = t.cuerpo;
  const fmtNum = (v: number | null | undefined, suffix = '') =>
    v === null || v === undefined || Number.isNaN(v) ? '—' : `${formatNumber(v, lang)}${suffix}`;
  const fmtDelta = (latest: number | null | undefined, base: number | null | undefined) => {
    if (latest === null || latest === undefined || base === null || base === undefined) return '—';
    const diff = Math.round((latest - base) * 10) / 10;
    if (diff === 0) return cu.same;
    return `${diff > 0 ? '+' : ''}${formatNumber(diff, lang)} cm`;
  };

  const ANTHROPOMETRY_2023 = state.reference.anthropometry2023;
  const NUTRITION_2023 = state.reference.nutrition2023;
  const PERIMETER_REFERENCES = state.reference.perimeterReferences;
  const isDemoReference = Boolean(state.reference.isDemo);
  const referenceYear = ANTHROPOMETRY_2023.date?.slice(0, 4) || '2023';
  // El informe de ejemplo no es del usuario: sus valores no se muestran como referencia.
  const weightReferenceKg = isDemoReference
    ? undefined
    : parseReferenceKg(PERIMETER_REFERENCES.weightKg);

  const [showAddSheet, setShowAddSheet] = useState(false);
  const [showStudySheet, setShowStudySheet] = useState(false);
  const [studySaved, setStudySaved] = useState(false);
  const [showProtocol, setShowProtocol] = useState(false);
  const [showAnthro2023, setShowAnthro2023] = useState(false);
  const [showNutrition2023, setShowNutrition2023] = useState(false);
  const [showAllLog, setShowAllLog] = useState(false);
  const [lightbox, setLightbox] = useState<{ photo: BodyPhoto; measurementId: string } | null>(null);
  const lightboxPhoto = lightbox?.photo ?? null;

  useBackToClose(lightboxPhoto !== null, () => setLightbox(null));
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  // Form state for new body measurement
  const [date, setDate] = useState(getTodayISO());
  const [weightKg, setWeightKg] = useState('');
  const [perimeters, setPerimeters] = useState(NO_PERIMETERS);
  const [fasting, setFasting] = useState(true);
  const [morning, setMorning] = useState(true);
  const [afterBathroom, setAfterBathroom] = useState(true);
  const [noWorkout, setNoWorkout] = useState(true);
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<BodyPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const perimeterLabels: Record<PerimeterKey, string> = {
    brazoRelajado: cu.armRelaxedFull,
    brazoTension: cu.armFlexedFull,
    cintura: cu.waist,
    cadera: cu.hip,
    musloMaximo: cu.thighMaxFull,
    musloMedio: cu.thighMid,
    pantorrilla: cu.calf,
  };

  const sortedMeasurements = useMemo(
    () => [...state.measurements].sort((a, b) => b.date.localeCompare(a.date)),
    [state.measurements]
  );

  const weighted = useMemo(
    () => sortedMeasurements.filter((m) => typeof m.weightKg === 'number'),
    [sortedMeasurements]
  );
  const latestWithWeight = weighted[0] as BodyMeasurement | undefined;
  const firstWithWeight = weighted.length > 1 ? weighted[weighted.length - 1] : undefined;
  const weightDelta =
    latestWithWeight?.weightKg && firstWithWeight?.weightKg
      ? Math.round((latestWithWeight.weightKg - firstWithWeight.weightKg) * 10) / 10
      : null;

  const withPerimeters = useMemo(
    () => sortedMeasurements.filter((m) => PERIMETER_KEYS.some((k) => m[k])),
    [sortedMeasurements]
  );
  const hasPerimeters = withPerimeters.length > 0;

  /**
   * Primera y última vez que se anotó cada medida, por separado: una medición con solo el peso o
   * solo la cintura no borra la comparación de las demás.
   */
  const firstAndLast = (pick: (m: BodyMeasurement) => number | null | undefined) => {
    const values = withPerimeters.map(pick).filter((v): v is number => typeof v === 'number' && v > 0);
    return {
      first: values.length > 1 ? values[values.length - 1] : null,
      latest: values.length > 0 ? values[0] : null,
    };
  };

  const weeklyWeight = useMemo(
    () => getWeeklyWeightAverage(state.measurements),
    [state.measurements]
  );

  const weightChartPoints = useMemo(() => {
    return [...state.measurements]
      .filter((m) => m.weightKg !== null)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((m) => ({
        label: formatDateShort(m.date),
        value: m.weightKg!,
      }));
  }, [state.measurements]);

  // Protein tracker
  const todayIso = getTodayISO();
  const todayProtein = state.proteinLogs.find((p) => p.date === todayIso);
  const recentProtein = [...state.proteinLogs]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7);
  // creatineLogs es opcional: los estados guardados antes de que existiera no lo traen.
  const creatineLogs = state.creatineLogs ?? [];
  const todayCreatine = creatineLogs.find((c) => c.date === todayIso);
  const recentCreatine = [...creatineLogs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);

  const hasAnyFieldFilled =
    weightKg.trim() !== '' ||
    PERIMETER_KEYS.some((k) => perimeters[k].trim() !== '') ||
    photos.length > 0;

  const openAddSheet = () => {
    // Si no quedó nada a medio cargar, la fecha vuelve a ser la de hoy.
    if (!hasAnyFieldFilled) setDate(getTodayISO());
    setFormError(null);
    setPhotoError(null);
    setShowAddSheet(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImageFile(file);
      if (hasRoomFor([...photos.map((p) => p.dataUrl), dataUrl].join(''))) {
        setPhotos((prev) => [...prev, { id: uid('ph'), label: file.name, dataUrl }]);
      } else {
        setPhotoError(cu.photoNoSpace);
      }
    } catch {
      setPhotoError(cu.photoError);
    } finally {
      setPhotoBusy(false);
    }
  };

  /** Borra una sola foto; la medición sigue con el resto de sus datos. */
  const handleDeletePhoto = () => {
    if (!lightbox || !window.confirm(cu.deletePhotoConfirm)) return;
    store.deleteMeasurementPhoto(lightbox.measurementId, lightbox.photo.id);
    setLightbox(null);
  };

  const handleSaveMeasurement = () => {
    if (!hasAnyFieldFilled || photoBusy) return;
    if (!date || date > getTodayISO()) {
      setFormError(cu.errDate);
      return;
    }
    const weight = parseOpt(weightKg);
    if (weight === 'invalid' || (weight !== null && (weight < 30 || weight > 250))) {
      setFormError(t.perfil.errWeight);
      return;
    }
    const values: Partial<Record<PerimeterKey, number | null>> = {};
    for (const key of PERIMETER_KEYS) {
      const v = parseOpt(perimeters[key]);
      if (v === 'invalid' || (v !== null && (v < 10 || v > 250))) {
        setFormError(cu.errPerimeter(perimeterLabels[key]));
        return;
      }
      values[key] = v;
    }

    store.addMeasurement({
      date,
      weightKg: weight,
      ...values,
      conditions: {
        fasting,
        morning,
        afterBathroom,
        noWorkout,
        toConfirm: !fasting || !morning,
        contextLabel: fasting && morning ? cu.contextFastedMorning : cu.contextOther,
      },
      notes: notes.trim() || undefined,
      photos: photos.length > 0 ? photos : undefined,
    });

    // Si es el peso más nuevo, también es el del perfil (igual que al anotarlo desde ahí).
    if (weight !== null && date >= (latestWithWeight?.date ?? '')) {
      store.updateProfile({ weightKg: weight });
    }

    setWeightKg('');
    setPerimeters(NO_PERIMETERS);
    setNotes('');
    setPhotos([]);
    setPhotoError(null);
    setFormError(null);
    setShowAddSheet(false);
  };

  const armDiff = firstAndLast((m) =>
    m.brazoTension && m.brazoRelajado
      ? Math.round((m.brazoTension - m.brazoRelajado) * 10) / 10
      : null
  );
  const waistToConfirm = withPerimeters.find((m) => m.cintura)?.conditions.toConfirm;
  const perimeterRows: {
    label: string;
    values: { first: number | null; latest: number | null };
    reference: string;
    computed?: boolean;
    mark?: string;
  }[] = [
    { label: cu.armRelaxed, values: firstAndLast((m) => m.brazoRelajado), reference: '—' },
    { label: cu.armFlexed, values: firstAndLast((m) => m.brazoTension), reference: cu.armDiffRef },
    { label: cu.armDiff, values: armDiff, reference: PERIMETER_REFERENCES.brazoDiff, computed: true },
    {
      label: cu.waist,
      values: firstAndLast((m) => m.cintura),
      reference: PERIMETER_REFERENCES.cintura,
      mark: waistToConfirm ? '*' : '',
    },
    { label: cu.hip, values: firstAndLast((m) => m.cadera), reference: PERIMETER_REFERENCES.cadera },
    { label: cu.thighMax, values: firstAndLast((m) => m.musloMaximo), reference: PERIMETER_REFERENCES.musloMaximo },
    { label: cu.thighMid, values: firstAndLast((m) => m.musloMedio), reference: PERIMETER_REFERENCES.musloMedio },
    { label: cu.calf, values: firstAndLast((m) => m.pantorrilla), reference: PERIMETER_REFERENCES.pantorrilla },
  ];

  return (
    <div className="stack-md">
      <div className="screen-header" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 className="screen-title">{cu.title}</h1>
          <p className="screen-subtitle">{cu.subtitle}</p>
        </div>
        <div className="row-center">
          <button
            type="button"
            className="btn btn-sm btn-glass"
            onClick={() => {
              setStudySaved(false);
              setShowStudySheet(true);
            }}
          >
            <FileUp size={15} /> {t.study.load}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={openAddSheet}
          >
            <Plus size={15} /> {cu.measure}
          </button>
        </div>
      </div>

      {studySaved && (
        <div className="glass-card-compact row-center text-sm" role="status">
          <Check size={16} color="var(--success)" /> {STUDY_COPY[lang].saved}
        </div>
      )}

      <div className="desk-cols">
      <div className="desk-col">
      {/* Proteína diaria */}
      <div className="glass-card-compact stack-xs">
        <div className="row-between">
          <div>
            <div className="font-bold text-sm">
              {cu.proteinGoal(state.profile.proteinGoalMin, state.profile.proteinGoalMax)}
            </div>
            {state.profile.monthlyWeightGainGoal && (
              <div className="text-xs text-muted">
                {cu.pace(state.profile.monthlyWeightGainGoal)}
              </div>
            )}
          </div>
          <div className="row-center">
            <button
              type="button"
              className={`chip ${todayProtein?.reachedGoal === true ? 'tone-success' : ''}`}
              aria-pressed={todayProtein?.reachedGoal === true}
              onClick={() => store.toggleProteinForDate(todayIso, true)}
            >
              <Check size={14} /> {t.common.yes}
            </button>
            <button
              type="button"
              className={`chip ${todayProtein?.reachedGoal === false ? 'tone-warning' : ''}`}
              aria-pressed={todayProtein?.reachedGoal === false}
              onClick={() => store.toggleProteinForDate(todayIso, false)}
            >
              <X size={14} /> {t.common.no}
            </button>
          </div>
        </div>

        {recentProtein.length > 0 && (
          <div className="chip-scroll">
            {recentProtein.map((p) => (
              <span
                key={p.date}
                className={`badge ${p.reachedGoal ? 'badge-success' : 'badge-warning'}`}
              >
                {formatDateShort(p.date)}: {p.reachedGoal ? t.common.yes : t.common.no}
              </span>
            ))}
          </div>
        )}

        <div className="divider" />

        {/* Creatina diaria */}
        <div className="row-between">
          <div>
            <div className="font-bold text-sm">{cu.creatine}</div>
            <div className="text-xs text-muted">{cu.creatineHint}</div>
          </div>
          <div className="row-center">
            <button
              type="button"
              className={`chip ${todayCreatine?.taken === true ? 'tone-success' : ''}`}
              aria-pressed={todayCreatine?.taken === true}
              onClick={() => store.toggleCreatineForDate(todayIso, true)}
            >
              <Check size={14} /> {t.common.yes}
            </button>
            <button
              type="button"
              className={`chip ${todayCreatine?.taken === false ? 'tone-warning' : ''}`}
              aria-pressed={todayCreatine?.taken === false}
              onClick={() => store.toggleCreatineForDate(todayIso, false)}
            >
              <X size={14} /> {t.common.no}
            </button>
          </div>
        </div>

        {recentCreatine.length > 0 && (
          <div className="chip-scroll">
            {recentCreatine.map((c) => (
              <span
                key={c.date}
                className={`badge ${c.taken ? 'badge-success' : 'badge-warning'}`}
              >
                {formatDateShort(c.date)}: {c.taken ? t.common.yes : t.common.no}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Peso corporal y promedio semanal */}
      <div className="glass-card stack-sm">
        <div className="row-between">
          <div className="row-center">
            <Scale size={18} color="var(--accent-primary)" />
            <span className="font-bold">{cu.bodyWeight}</span>
          </div>
          {!isDemoReference && (
            <span className="badge badge-info">{cu.reportRef(PERIMETER_REFERENCES.weightKg)}</span>
          )}
        </div>

        <div className="grid-3">
          <div className="solid-metric-box">
            <span className="font-bold" style={{ fontSize: 21 }}>
              {weeklyWeight.average !== null ? fmtNum(weeklyWeight.average) : '—'}
            </span>
            <span className="solid-unit">{cu.weeklyAvg}</span>
          </div>
          <div className="solid-metric-box">
            <span className="font-bold" style={{ fontSize: 21 }}>
              {fmtNum(latestWithWeight?.weightKg)}
            </span>
            <span className="solid-unit">{cu.latest}</span>
          </div>
          <div className="solid-metric-box">
            <span className="font-bold" style={{ fontSize: 21 }}>
              {weightDelta !== null
                ? `${weightDelta > 0 ? '+' : ''}${formatNumber(weightDelta, lang)}`
                : '—'}
            </span>
            <span className="solid-unit">
              {firstWithWeight ? cu.vsBase(formatDateShort(firstWithWeight.date)) : `${cu.thChange} (kg)`}
            </span>
          </div>
        </div>

        {latestWithWeight?.conditions.toConfirm && (
          <div className="text-xs" style={{ color: 'var(--warning)' }}>
            {cu.retakeWarning(latestWithWeight.conditions.contextLabel ?? cu.contextOther)}
          </div>
        )}

        <MiniChart
          points={weightChartPoints}
          unit="kg"
          referenceValue={weightReferenceKg}
          referenceLabel={
            weightReferenceKg !== undefined
              ? cu.refLabel(formatNumber(weightReferenceKg, lang))
              : undefined
          }
          emptyText={t.common.noChartData}
          language={lang}
          ariaLabel={
            latestWithWeight
              ? `${cu.bodyWeight}: ${[firstWithWeight, latestWithWeight]
                  .filter((m): m is BodyMeasurement => m !== undefined)
                  .map((m) => `${formatDateShort(m.date)} ${fmtNum(m.weightKg, ' kg')}`)
                  .join(' → ')}`
              : undefined
          }
        />
        {weightChartPoints.length === 1 && (
          <p className="text-xs text-muted" style={{ margin: 0 }}>{t.progreso.onePoint}</p>
        )}
      </div>

      </div>
      <div className="desk-col">
      {/* Tabla comparativa de perímetros */}
      <div className="glass-card stack-sm">
        <div className="row-between">
          <div className="row-center">
            <Ruler size={18} color="var(--accent-secondary)" />
            <span className="font-bold">{cu.perimeters}</span>
          </div>
          {hasPerimeters && (
            <span className="text-xs text-muted">
              {withPerimeters.length > 1
                ? `${formatDateShort(withPerimeters[withPerimeters.length - 1].date)} → `
                : ''}
              {formatDateShort(withPerimeters[0].date)}
            </span>
          )}
        </div>

        {!hasPerimeters ? (
          <p className="text-sm text-secondary" style={{ margin: 0 }}>{cu.noPerimeters}</p>
        ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>{cu.thMeasure}</th>
              <th>{cu.thFirst}</th>
              <th>{cu.thLatest}</th>
              <th>{cu.thChange}</th>
              {!isDemoReference && <th>{cu.thRef}</th>}
            </tr>
          </thead>
          <tbody>
            {perimeterRows.map((row) => (
              <tr key={row.label}>
                <td className={row.computed ? 'text-muted' : undefined}>{row.label}</td>
                <td>{fmtNum(row.values.first)}</td>
                <td
                  className="font-bold"
                  style={row.computed ? { color: 'var(--accent-primary)' } : undefined}
                >
                  {fmtNum(row.values.latest)}
                  {row.mark}
                </td>
                <td>{fmtDelta(row.values.latest, row.values.first)}</td>
                {!isDemoReference && <td className="text-muted">{row.reference}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        )}
      </div>

      {/* Historial de mediciones y fotos */}
      <div className="glass-card stack-sm">
        <div className="font-bold">{cu.log(sortedMeasurements.length)}</div>
        <div className="stack-xs">
          {sortedMeasurements.length === 0 && (
            <p className="text-xs text-muted" style={{ margin: 0 }}>{cu.noMeasurements}</p>
          )}
          {(showAllLog ? sortedMeasurements : sortedMeasurements.slice(0, LOG_LIMIT)).map((m) => (
            <div key={m.id} className="glass-soft stack-xs" style={{ padding: '10px 12px' }}>
              <div className="row-between">
                <div>
                  <span className="font-bold text-sm">{formatDateShort(m.date)}</span>{' '}
                  {m.weightKg !== null && (
                    <span className="solid-metric-pill text-xs">{fmtNum(m.weightKg, ' kg')}</span>
                  )}
                </div>
                <div className="row-center">
                  {m.conditions.toConfirm && (
                    <span className="badge badge-warning">{t.common.toConfirm}</span>
                  )}
                  {m.id !== 'm-2023-01-11' && (
                    <button
                      type="button"
                      className="btn btn-sm btn-glass"
                      style={{ minHeight: 44, minWidth: 44, padding: 0 }}
                      aria-label={`${cu.deleteMeasurement} ${formatDateShort(m.date)}`}
                      onClick={() => {
                        if (window.confirm(cu.deleteConfirm(formatDateShort(m.date)))) {
                          store.deleteMeasurement(m.id);
                        }
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
              {m.conditions.contextLabel && (
                <div className="text-xs text-muted">{m.conditions.contextLabel}</div>
              )}
              {m.notes && <div className="text-xs text-secondary">{m.notes}</div>}
              {m.photos && m.photos.length > 0 && (
                <div className="chip-scroll">
                  {m.photos.map((ph) => (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => setLightbox({ photo: ph, measurementId: m.id })}
                      aria-label={cu.viewPhoto(ph.label)}
                    >
                      <img
                        src={ph.dataUrl}
                        alt={ph.label}
                        loading="lazy"
                        decoding="async"
                        style={{
                          width: 72,
                          height: 72,
                          objectFit: 'cover',
                          borderRadius: 10,
                          border: '1px solid var(--glass-border-strong)',
                          display: 'block',
                        }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {sortedMeasurements.length > LOG_LIMIT && (
            <button
              type="button"
              className="more-toggle"
              aria-expanded={showAllLog}
              onClick={() => setShowAllLog((v) => !v)}
            >
              {showAllLog ? t.progreso.showLess : cu.showAll(sortedMeasurements.length)}
            </button>
          )}
        </div>
      </div>

      {/* Protocolo de medición corporal (colapsable) */}
      <div className="glass-card-compact stack-xs">
        <button
          type="button"
          className="row-between"
          style={{ width: '100%', minHeight: 44 }}
          aria-expanded={showProtocol}
          onClick={() => setShowProtocol((v) => !v)}
        >
          <span className="row-center font-bold text-sm">
            <Info size={16} color="var(--accent-primary)" /> {cu.protocol}
          </span>
          {showProtocol ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </button>

        {showProtocol && (
          <div className="stack-xs" style={{ marginTop: 8 }}>
            <p className="text-xs text-secondary" style={{ margin: 0 }}>
              {cu.protocolText}
            </p>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{cu.thMeasure}</th>
                  <th>{cu.thWhere}</th>
                  <th>{cu.thState}</th>
                </tr>
              </thead>
              <tbody>
                {MEASUREMENT_PROTOCOL.map((row) => (
                  <tr key={row.name}>
                    <td className="font-bold">{row.name}</td>
                    <td>{row.where}</td>
                    <td className="text-muted">{row.state}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Informe y plan propios: con el de ejemplo no se muestran */}
      {!isDemoReference && (
      <>
      {/* Antropometría 2023 (línea de base) */}
      <div className="glass-card-compact stack-xs">
        <button
          type="button"
          className="row-between"
          style={{ width: '100%', minHeight: 44 }}
          aria-expanded={showAnthro2023}
          onClick={() => setShowAnthro2023((v) => !v)}
        >
          <span className="row-center font-bold text-sm" style={{ textAlign: 'left' }}>
            {cu.anthroTitle(referenceYear)}
          </span>
          {showAnthro2023 ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </button>

        {showAnthro2023 && (
          <div className="stack-sm" style={{ marginTop: 8 }}>
            <div className="chip-row">
              <span className="badge badge-info">{cu.height(ANTHROPOMETRY_2023.heightCm)}</span>
              <span className="badge badge-warning">
                {cu.muscleBone(ANTHROPOMETRY_2023.muscleBoneRatio, ANTHROPOMETRY_2023.muscleBoneRef)}
              </span>
              <span className="badge badge-muted">
                {cu.skinfoldsSum(ANTHROPOMETRY_2023.skinfoldsSumMm)}
              </span>
            </div>

            <table className="data-table">
              <thead>
                <tr>
                  <th>{cu.thComponent}</th>
                  <th>%</th>
                  <th>Kg</th>
                  <th>{cu.thReference}</th>
                </tr>
              </thead>
              <tbody>
                {ANTHROPOMETRY_2023.components.map((c) => (
                  <tr key={c.name}>
                    <td className="font-bold">{c.name}</td>
                    <td>{formatNumber(c.pct, lang)} %</td>
                    <td>{formatNumber(c.kg, lang)}</td>
                    <td className="text-muted">{c.ref}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="text-xs text-secondary">
              <strong>{cu.reportGoal}</strong> {ANTHROPOMETRY_2023.goalSummary}
            </div>
            <div className="text-xs text-muted">
              {cu.skinfolds}{' '}
              {ANTHROPOMETRY_2023.skinfolds.map((s) => `${s.name} ${s.mm}`).join(' · ')}
            </div>
          </div>
        )}
      </div>

      {/* Plan de alimentación 2023 (referencia) */}
      <div className="glass-card-compact stack-xs">
        <button
          type="button"
          className="row-between"
          style={{ width: '100%', minHeight: 44 }}
          aria-expanded={showNutrition2023}
          onClick={() => setShowNutrition2023((v) => !v)}
        >
          <span className="row-center font-bold text-sm" style={{ textAlign: 'left' }}>
            {cu.nutritionTitle(referenceYear)}
          </span>
          {showNutrition2023 ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </button>

        {showNutrition2023 && (
          <div className="stack-xs" style={{ marginTop: 8 }}>
            <div className="text-xs text-muted">
              {cu.calculatedFor(NUTRITION_2023.calculatedForKg, NUTRITION_2023.stage)}
            </div>
            <div className="chip-row">
              {NUTRITION_2023.portions.map((p) => (
                <span key={p.group} className="badge badge-muted">
                  {p.count} {p.group}
                </span>
              ))}
            </div>
            <p className="text-xs text-secondary" style={{ margin: '4px 0 0' }}>
              {NUTRITION_2023.proteinGoalNote}
            </p>
            <p className="text-xs text-muted" style={{ margin: 0 }}>
              <strong>{cu.wheyLabel}</strong> {NUTRITION_2023.wheyNote}
            </p>
            <p className="text-xs text-muted" style={{ margin: 0 }}>
              <strong>{cu.creatineLabel}</strong> {NUTRITION_2023.creatineNote}
            </p>
          </div>
        )}
      </div>

      </>
      )}
      </div>
      </div>

      {/* LIGHTBOX DE FOTO */}
      {lightboxPhoto && (
        <div
          className="photo-lightbox"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.label}
        >
          <button
            type="button"
            className="btn btn-sm btn-glass"
            style={{ position: 'absolute', top: 18, right: 18, minHeight: 44, minWidth: 44, padding: 0 }}
            autoFocus
            onClick={() => setLightbox(null)}
            aria-label={cu.closePhoto}
          >
            <X size={20} />
          </button>
          <img
            src={lightboxPhoto.dataUrl}
            alt={lightboxPhoto.label}
            style={{ maxWidth: '94vw', maxHeight: '74dvh', borderRadius: 16, objectFit: 'contain' }}
          />
          <button
            type="button"
            className="btn btn-danger"
            style={{ position: 'absolute', bottom: 'calc(22px + env(safe-area-inset-bottom, 0px))' }}
            onClick={(e) => {
              e.stopPropagation();
              handleDeletePhoto();
            }}
          >
            <Trash2 size={16} /> {cu.deletePhoto}
          </button>
        </div>
      )}

      {/* SHEET: CARGAR ESTUDIO (lo lee Claude en el servidor; se revisa antes de guardar) */}
      <BottomSheet
        closeLabel={t.common.close}
        open={showStudySheet}
        title={t.study.title}
        onClose={() => setShowStudySheet(false)}
      >
        <StudyUpload
          language={lang}
          available={studyAvailable}
          guest={guest}
          onSave={(study) => {
            saveStudy(store, study, lang);
            setShowStudySheet(false);
            setStudySaved(true);
          }}
          onCancel={() => setShowStudySheet(false)}
        />
      </BottomSheet>

      {/* SHEET: NUEVA MEDICIÓN */}
      <BottomSheet
        closeLabel={t.common.close}
        open={showAddSheet}
        title={cu.addTitle}
        onClose={() => setShowAddSheet(false)}
      >
        <div className="stack-sm">
          <div className="grid-2">
            <div className="stack-xs">
              <label className="section-label" htmlFor="measurement-date">
                {cu.date}
              </label>
              <input
                id="measurement-date"
                type="date"
                className="input"
                max={getTodayISO()}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setFormError(null);
                }}
              />
            </div>
            <div className="stack-xs">
              <label className="section-label" htmlFor="measurement-weight">
                {cu.weightKg}
              </label>
              <input
                id="measurement-weight"
                inputMode="decimal"
                className="input"
                placeholder={cu.weightPlaceholder}
                value={weightKg}
                onChange={(e) => {
                  setWeightKg(e.target.value);
                  setFormError(null);
                }}
              />
            </div>
          </div>

          <div className="stack-xs">
            <span className="section-label" style={{ margin: 0 }}>
              {cu.conditions}
            </span>
            <div className="chip-row">
              <button
                type="button"
                className={`chip ${fasting ? 'tone-success' : ''}`}
                aria-pressed={fasting}
                onClick={() => setFasting((v) => !v)}
              >
                {cu.fasting}
              </button>
              <button
                type="button"
                className={`chip ${morning ? 'tone-success' : ''}`}
                aria-pressed={morning}
                onClick={() => setMorning((v) => !v)}
              >
                {cu.morning}
              </button>
              <button
                type="button"
                className={`chip ${afterBathroom ? 'tone-success' : ''}`}
                aria-pressed={afterBathroom}
                onClick={() => setAfterBathroom((v) => !v)}
              >
                {cu.afterBathroom}
              </button>
              <button
                type="button"
                className={`chip ${noWorkout ? 'tone-success' : ''}`}
                aria-pressed={noWorkout}
                onClick={() => setNoWorkout((v) => !v)}
              >
                {cu.noWorkout}
              </button>
            </div>
          </div>

          <div className="section-label" style={{ margin: '4px 0 0' }}>
            {cu.perimetersOptional}
          </div>
          <div className="grid-2">
            {PERIMETER_KEYS.map((key) => (
              <label key={key} className="study-field">
                <span>{perimeterLabels[key]}</span>
                <input
                  inputMode="decimal"
                  className="input"
                  value={perimeters[key]}
                  onChange={(e) => {
                    const value = e.target.value;
                    setPerimeters((prev) => ({ ...prev, [key]: value }));
                    setFormError(null);
                  }}
                />
              </label>
            ))}
          </div>

          <div className="stack-xs">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => void handlePhotoUpload(e)}
            />
            <button
              type="button"
              className="btn btn-glass btn-full"
              disabled={photoBusy}
              onClick={() => photoInputRef.current?.click()}
            >
              <Camera size={16} /> {cu.addPhoto}
            </button>
            <div className="text-xs text-muted">{guest ? cu.photoHintGuest : cu.photoHintAccount}</div>
            {photoError && (
              <div className="text-xs" role="alert" style={{ color: 'var(--danger)' }}>
                {photoError}
              </div>
            )}
            {photos.length > 0 && (
              <div className="chip-row">
                {photos.map((ph) => (
                  <span key={ph.id} className="glass-soft row-center" style={{ paddingLeft: 6 }}>
                    <img
                      src={ph.dataUrl}
                      alt={cu.photoAttached}
                      style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8 }}
                    />
                    <button
                      type="button"
                      style={{ width: 44, height: 52 }}
                      onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== ph.id))}
                      aria-label={cu.removePhoto}
                    >
                      <X size={16} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <textarea
            className="textarea"
            placeholder={cu.notesPlaceholder}
            aria-label={cu.notesPlaceholder}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          {formError && (
            <div className="text-sm" role="alert" style={{ color: 'var(--danger)' }}>
              {formError}
            </div>
          )}
          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            disabled={!hasAnyFieldFilled || photoBusy}
            onClick={handleSaveMeasurement}
          >
            {hasAnyFieldFilled ? cu.save : cu.enterOne}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
