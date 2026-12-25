import { useMemo, useState } from 'react';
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
import type { AppLanguage, BodyPhoto } from '../types/gym';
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

function compressImageFile(file: File, maxDim = 960, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_error'));
    reader.onload = () => {
      const rawUrl = String(reader.result ?? '');
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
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
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(rawUrl);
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
  const [lightboxPhoto, setLightboxPhoto] = useState<BodyPhoto | null>(null);

  useBackToClose(lightboxPhoto !== null, () => setLightboxPhoto(null));

  // Form state for new body measurement
  const [date, setDate] = useState(getTodayISO());
  const [weightKg, setWeightKg] = useState('');
  const [brazoRelajado, setBrazoRelajado] = useState('');
  const [brazoTension, setBrazoTension] = useState('');
  const [cintura, setCintura] = useState('');
  const [cadera, setCadera] = useState('');
  const [musloMaximo, setMusloMaximo] = useState('');
  const [musloMedio, setMusloMedio] = useState('');
  const [pantorrilla, setPantorrilla] = useState('');
  const [fasting, setFasting] = useState(true);
  const [morning, setMorning] = useState(true);
  const [afterBathroom, setAfterBathroom] = useState(true);
  const [noWorkout, setNoWorkout] = useState(true);
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<BodyPhoto[]>([]);
  const [photoError, setPhotoError] = useState(false);

  const sortedMeasurements = useMemo(
    () => [...state.measurements].sort((a, b) => b.date.localeCompare(a.date)),
    [state.measurements]
  );

  const baseline2023 = useMemo(
    () =>
      sortedMeasurements.find((m) => m.date === '2023-01-11') ??
      sortedMeasurements[sortedMeasurements.length - 1],
    [sortedMeasurements]
  );

  const latestWithWeight = useMemo(
    () => sortedMeasurements.find((m) => m.weightKg !== null) ?? sortedMeasurements[0],
    [sortedMeasurements]
  );

  const latestWithPerimeters = useMemo(
    () =>
      sortedMeasurements.find(
        (m) =>
          m.brazoRelajado ||
          m.brazoTension ||
          m.cintura ||
          m.cadera ||
          m.musloMaximo ||
          m.musloMedio ||
          m.pantorrilla
      ) ?? sortedMeasurements[0],
    [sortedMeasurements]
  );

  const hasPerimeters = Boolean(
    latestWithPerimeters &&
      (latestWithPerimeters.brazoRelajado ||
        latestWithPerimeters.brazoTension ||
        latestWithPerimeters.cintura ||
        latestWithPerimeters.cadera ||
        latestWithPerimeters.musloMaximo ||
        latestWithPerimeters.musloMedio ||
        latestWithPerimeters.pantorrilla)
  );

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

  const parseOpt = (val: string): number | null => {
    const clean = val.trim().replace(',', '.');
    if (!clean) return null;
    const n = Number(clean);
    return Number.isNaN(n) ? null : n;
  };

  const hasAnyFieldFilled = useMemo(() => {
    return (
      parseOpt(weightKg) !== null ||
      parseOpt(brazoRelajado) !== null ||
      parseOpt(brazoTension) !== null ||
      parseOpt(cintura) !== null ||
      parseOpt(cadera) !== null ||
      parseOpt(musloMaximo) !== null ||
      parseOpt(musloMedio) !== null ||
      parseOpt(pantorrilla) !== null ||
      photos.length > 0
    );
  }, [
    weightKg,
    brazoRelajado,
    brazoTension,
    cintura,
    cadera,
    musloMaximo,
    musloMedio,
    pantorrilla,
    photos.length,
  ]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(false);
    try {
      const dataUrl = await compressImageFile(file);
      if (dataUrl) {
        setPhotos((prev) => [...prev, { id: uid('ph'), label: file.name, dataUrl }]);
      } else {
        setPhotoError(true);
      }
    } catch {
      setPhotoError(true);
    }
    e.target.value = '';
  };

  const handleSaveMeasurement = () => {
    if (!hasAnyFieldFilled) return;

    store.addMeasurement({
      date,
      weightKg: parseOpt(weightKg),
      brazoRelajado: parseOpt(brazoRelajado),
      brazoTension: parseOpt(brazoTension),
      cintura: parseOpt(cintura),
      cadera: parseOpt(cadera),
      musloMaximo: parseOpt(musloMaximo),
      musloMedio: parseOpt(musloMedio),
      pantorrilla: parseOpt(pantorrilla),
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

    setWeightKg('');
    setBrazoRelajado('');
    setBrazoTension('');
    setCintura('');
    setCadera('');
    setMusloMaximo('');
    setMusloMedio('');
    setPantorrilla('');
    setNotes('');
    setPhotos([]);
    setPhotoError(false);
    setShowAddSheet(false);
  };

  const baseArmDiff =
    baseline2023?.brazoTension && baseline2023?.brazoRelajado
      ? Math.round((baseline2023.brazoTension - baseline2023.brazoRelajado) * 10) / 10
      : null;
  const latestArmDiff =
    latestWithPerimeters?.brazoTension && latestWithPerimeters?.brazoRelajado
      ? Math.round((latestWithPerimeters.brazoTension - latestWithPerimeters.brazoRelajado) * 10) /
        10
      : null;

  return (
    <div className="stack-md">
      <div className="screen-header">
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
            onClick={() => setShowAddSheet(true)}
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
              {latestWithWeight?.weightKg && baseline2023?.weightKg
                ? `${latestWithWeight.weightKg - baseline2023.weightKg > 0 ? '+' : ''}${formatNumber(
                    latestWithWeight.weightKg - baseline2023.weightKg,
                    lang
                  )}`
                : '—'}
            </span>
            <span className="solid-unit">
              {baseline2023 ? cu.vsBase(baseline2023.date.slice(0, 4)) : `${cu.thChange} (kg)`}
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
        />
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
          {hasPerimeters && baseline2023 && latestWithPerimeters && (
            <span className="text-xs text-muted">
              {formatDateShort(baseline2023.date)} vs {formatDateShort(latestWithPerimeters.date)}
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
              <th>{baseline2023 ? baseline2023.date.slice(0, 4) : referenceYear}</th>
              <th>{cu.thLatest}</th>
              <th>{cu.thChange}</th>
              {!isDemoReference && <th>{cu.thRef}</th>}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{cu.armRelaxed}</td>
              <td>{fmtNum(baseline2023?.brazoRelajado)}</td>
              <td className="font-bold">{fmtNum(latestWithPerimeters?.brazoRelajado)}</td>
              <td>{fmtDelta(latestWithPerimeters?.brazoRelajado, baseline2023?.brazoRelajado)}</td>
              {!isDemoReference && <td className="text-muted">—</td>}
            </tr>
            <tr>
              <td>{cu.armFlexed}</td>
              <td>{fmtNum(baseline2023?.brazoTension)}</td>
              <td className="font-bold">{fmtNum(latestWithPerimeters?.brazoTension)}</td>
              <td>{fmtDelta(latestWithPerimeters?.brazoTension, baseline2023?.brazoTension)}</td>
              {!isDemoReference && <td className="text-muted">{cu.armDiffRef}</td>}
            </tr>
            <tr>
              <td className="text-muted">{cu.armDiff}</td>
              <td>{fmtNum(baseArmDiff)}</td>
              <td className="font-bold" style={{ color: 'var(--accent-primary)' }}>
                {fmtNum(latestArmDiff)}
              </td>
              <td>{fmtDelta(latestArmDiff, baseArmDiff)}</td>
              {!isDemoReference && <td className="text-muted">{PERIMETER_REFERENCES.brazoDiff}</td>}
            </tr>
            <tr>
              <td>{cu.waist}</td>
              <td>{fmtNum(baseline2023?.cintura)}</td>
              <td className="font-bold">
                {fmtNum(latestWithPerimeters?.cintura)}
                {latestWithPerimeters?.conditions.toConfirm ? '*' : ''}
              </td>
              <td>{fmtDelta(latestWithPerimeters?.cintura, baseline2023?.cintura)}</td>
              {!isDemoReference && <td className="text-muted">{PERIMETER_REFERENCES.cintura}</td>}
            </tr>
            <tr>
              <td>{cu.hip}</td>
              <td>{fmtNum(baseline2023?.cadera)}</td>
              <td className="font-bold">{fmtNum(latestWithPerimeters?.cadera)}</td>
              <td>{fmtDelta(latestWithPerimeters?.cadera, baseline2023?.cadera)}</td>
              {!isDemoReference && <td className="text-muted">{PERIMETER_REFERENCES.cadera}</td>}
            </tr>
            <tr>
              <td>{cu.thighMax}</td>
              <td>{fmtNum(baseline2023?.musloMaximo)}</td>
              <td className="font-bold">{fmtNum(latestWithPerimeters?.musloMaximo)}</td>
              <td>{fmtDelta(latestWithPerimeters?.musloMaximo, baseline2023?.musloMaximo)}</td>
              {!isDemoReference && <td className="text-muted">{PERIMETER_REFERENCES.musloMaximo}</td>}
            </tr>
            <tr>
              <td>{cu.thighMid}</td>
              <td>{fmtNum(baseline2023?.musloMedio)}</td>
              <td className="font-bold">{fmtNum(latestWithPerimeters?.musloMedio)}</td>
              <td>{fmtDelta(latestWithPerimeters?.musloMedio, baseline2023?.musloMedio)}</td>
              {!isDemoReference && <td className="text-muted">{PERIMETER_REFERENCES.musloMedio}</td>}
            </tr>
            <tr>
              <td>{cu.calf}</td>
              <td>{fmtNum(baseline2023?.pantorrilla)}</td>
              <td className="font-bold">{fmtNum(latestWithPerimeters?.pantorrilla)}</td>
              <td>{fmtDelta(latestWithPerimeters?.pantorrilla, baseline2023?.pantorrilla)}</td>
              {!isDemoReference && <td className="text-muted">{PERIMETER_REFERENCES.pantorrilla}</td>}
            </tr>
          </tbody>
        </table>
        )}
      </div>

      {/* Historial de mediciones y fotos */}
      <div className="glass-card stack-sm">
        <div className="font-bold">{cu.log(sortedMeasurements.length)}</div>
        <div className="stack-xs">
          {sortedMeasurements.map((m) => (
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
                      style={{ minHeight: 30, padding: '4px 8px' }}
                      aria-label={cu.deleteMeasurement}
                      onClick={() => {
                        if (window.confirm(cu.deleteConfirm(formatDateShort(m.date)))) {
                          store.deleteMeasurement(m.id);
                        }
                      }}
                    >
                      <Trash2 size={13} />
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
                      onClick={() => setLightboxPhoto(ph)}
                      aria-label={cu.viewPhoto(ph.label)}
                    >
                      <img
                        src={ph.dataUrl}
                        alt={ph.label}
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
        </div>
      </div>

      {/* Protocolo de medición corporal (colapsable) */}
      <div className="glass-card-compact stack-xs">
        <button
          type="button"
          className="row-between"
          style={{ width: '100%' }}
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
          style={{ width: '100%' }}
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
          style={{ width: '100%' }}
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
          onClick={() => setLightboxPhoto(null)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            className="btn btn-sm btn-glass"
            style={{ position: 'absolute', top: 18, right: 18 }}
            onClick={() => setLightboxPhoto(null)}
            aria-label={cu.closePhoto}
          >
            <X size={20} />
          </button>
          <img
            src={lightboxPhoto.dataUrl}
            alt={lightboxPhoto.label}
            style={{ maxWidth: '94vw', maxHeight: '84dvh', borderRadius: 16, objectFit: 'contain' }}
          />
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
                value={date}
                onChange={(e) => setDate(e.target.value)}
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
                onChange={(e) => setWeightKg(e.target.value)}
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
            <input
              inputMode="decimal"
              className="input"
              placeholder={cu.armRelaxedFull}
              aria-label={cu.armRelaxedFull}
              value={brazoRelajado}
              onChange={(e) => setBrazoRelajado(e.target.value)}
            />
            <input
              inputMode="decimal"
              className="input"
              placeholder={cu.armFlexedFull}
              aria-label={cu.armFlexedFull}
              value={brazoTension}
              onChange={(e) => setBrazoTension(e.target.value)}
            />
            <input
              inputMode="decimal"
              className="input"
              placeholder={cu.waist}
              aria-label={cu.waist}
              value={cintura}
              onChange={(e) => setCintura(e.target.value)}
            />
            <input
              inputMode="decimal"
              className="input"
              placeholder={cu.hip}
              aria-label={cu.hip}
              value={cadera}
              onChange={(e) => setCadera(e.target.value)}
            />
            <input
              inputMode="decimal"
              className="input"
              placeholder={cu.thighMaxFull}
              aria-label={cu.thighMaxFull}
              value={musloMaximo}
              onChange={(e) => setMusloMaximo(e.target.value)}
            />
            <input
              inputMode="decimal"
              className="input"
              placeholder={cu.thighMid}
              aria-label={cu.thighMid}
              value={musloMedio}
              onChange={(e) => setMusloMedio(e.target.value)}
            />
            <input
              inputMode="decimal"
              className="input"
              placeholder={cu.calf}
              aria-label={cu.calf}
              value={pantorrilla}
              onChange={(e) => setPantorrilla(e.target.value)}
            />
          </div>

          <div className="stack-xs">
            <label className="btn btn-sm btn-glass" style={{ cursor: 'pointer' }}>
              <Camera size={16} /> {cu.addPhoto}
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handlePhotoUpload}
              />
            </label>
            {photoError && (
              <div className="text-xs" role="alert" style={{ color: 'var(--danger)' }}>
                {cu.photoError}
              </div>
            )}
            {photos.length > 0 && (
              <div className="chip-row">
                {photos.map((ph) => (
                  <span key={ph.id} className="badge badge-info">
                    {cu.photoAttached}
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== ph.id))}
                      aria-label={cu.removePhoto}
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <textarea
            className="textarea"
            placeholder={cu.notesPlaceholder}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            disabled={!hasAnyFieldFilled}
            onClick={handleSaveMeasurement}
          >
            {hasAnyFieldFilled ? cu.save : cu.enterOne}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
