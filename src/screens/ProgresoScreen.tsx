import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Award,
  Clock,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AddSetForm, ExercisePicker } from '../components/AddSet';
import { BottomSheet } from '../components/BottomSheet';
import { SetEditor } from '../components/SetEditor';
import { MiniChart } from '../components/MiniChart';
import { APP_COPY, detectLanguage } from '../i18n/appCopy';
import type { GymStore } from '../store/useGymStore';
import type { AppLanguage, Exercise, LoggedSet, Session } from '../types/gym';
import {
  computeExerciseRecords,
  computeExerciseSuggestion,
  detectPlateauExercises,
  estimate1RM,
  formatDateLong,
  formatDateShort,
  formatNumber,
  formatWeight,
  getExerciseHistory,
  getLastExercisePerformance,
  getSessionAverageEffort,
  getWeeklySetsByMuscle,
} from '../utils/calculations';
import { importBackupFile } from '../utils/backup';

interface ProgresoScreenProps {
  store: GymStore;
  language?: AppLanguage;
}

const LIST_LIMIT = 4;

type ChartMode = 'weight' | '1rm' | 'reps';

/** El ejercicio con más sesiones: es el que tiene un progreso para mostrar. */
function mostTrained(exercises: Exercise[], sessions: Session[]): string {
  const count = new Map<string, number>();
  for (const s of sessions) {
    for (const id of new Set(s.blocks.flatMap((b) => b.sets.map((x) => x.exerciseId)))) {
      count.set(id, (count.get(id) ?? 0) + 1);
    }
  }
  return [...exercises].sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0))[0]?.id ?? '';
}

export function ProgresoScreen({ store, language }: ProgresoScreenProps) {
  const { state } = store;
  const lang = language ?? detectLanguage(state.profile.language);
  const t = APP_COPY[lang];
  const pr = t.progreso;
  const fw = (w: number | null) => formatWeight(w, lang);
  /** Sin ",0" en los enteros y con los cuartos de kilo completos: 60 · 62,5 · 21,25. */
  const num = (v: number) =>
    formatNumber(v, lang, Number.isInteger(v) ? 0 : Math.round(v * 10) / 10 === v ? 1 : 2);
  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises]
  );
  // La sesión en curso está a medias: no se compara con las terminadas.
  const finishedSessions = useMemo(
    () => state.sessions.filter((s) => s.id !== state.activeSessionId),
    [state.sessions, state.activeSessionId]
  );
  const records = useMemo(() => computeExerciseRecords(state.sessions), [state.sessions]);
  const weeklyMuscles = useMemo(
    () => getWeeklySetsByMuscle(state.sessions, state.exercises, 7),
    [state.sessions, state.exercises]
  );

  // Exercises that actually have history
  const trackedExercises = useMemo(() => {
    const ids = new Set<string>();
    for (const s of state.sessions) {
      for (const b of s.blocks) {
        for (const st of b.sets) ids.add(st.exerciseId);
      }
    }
    return state.exercises.filter((e) => ids.has(e.id));
  }, [state.exercises, state.sessions]);

  const [chartExId, setChartExId] = useState<string>(() => mostTrained(trackedExercises, state.sessions));
  const [chartMode, setChartMode] = useState<ChartMode>('weight');
  const [sessionChartMode, setSessionChartMode] = useState<
    'sets' | 'duration' | 'exhaustion' | 'effort'
  >('sets');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [showBackupSheet, setShowBackupSheet] = useState(false);
  const [importStatus, setImportStatus] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline confirm editor inside Session Detail
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  // Agregar lo que faltó: se elige el ejercicio (o viene del bloque) y se completa la serie.
  const [addingExerciseId, setAddingExerciseId] = useState<string | null>(null);
  const [pickingExercise, setPickingExercise] = useState(false);
  const openSession = (id: string | null) => {
    setEditingSetId(null);
    setAddingExerciseId(null);
    setPickingExercise(false);
    setSelectedSessionId(id);
  };

  useEffect(() => {
    if (trackedExercises.length > 0 && !trackedExercises.some((e) => e.id === chartExId)) {
      setChartExId(mostTrained(trackedExercises, state.sessions));
    }
  }, [trackedExercises, chartExId, state.sessions]);

  const selectedSession = useMemo(
    () => (selectedSessionId ? state.sessions.find((s) => s.id === selectedSessionId) ?? null : null),
    [selectedSessionId, state.sessions]
  );

  // Automatic analysis: ready to progress, plateaus, muscle alerts, pending confirmations
  const readyToProgress = useMemo(() => {
    return trackedExercises
      .map((ex) => ({ ex, sug: computeExerciseSuggestion(ex, state.sessions, undefined, lang) }))
      .filter((item) => item.sug.action === 'increase');
  }, [trackedExercises, state.sessions, lang]);

  const plateaus = useMemo(
    () => detectPlateauExercises(trackedExercises, state.sessions),
    [trackedExercises, state.sessions]
  );

  const highVolumeMuscles = useMemo(
    () => weeklyMuscles.filter((m) => m.sets > 20),
    [weeklyMuscles]
  );

  const pendingConfirmCount = useMemo(() => {
    let count = 0;
    for (const s of state.sessions) {
      for (const b of s.blocks) {
        for (const st of b.sets) {
          if (st.toConfirm) count += 1;
        }
      }
    }
    return count;
  }, [state.sessions]);

  const totalWeeklySets = weeklyMuscles.reduce((a, m) => a + m.sets, 0);

  // Quick comparisons: última vs anterior & peso vs inicio 2023
  const quickComparison = useMemo(() => {
    const sorted = [...finishedSessions].sort((a, b) => b.startTime.localeCompare(a.startTime));
    const latest = sorted[0];
    const prev = sorted[1];
    const latestSets = latest ? latest.blocks.reduce((a, b) => a + b.sets.length, 0) : 0;
    const prevSets = prev ? prev.blocks.reduce((a, b) => a + b.sets.length, 0) : 0;

    const weightedMeas = [...state.measurements]
      .filter((m) => typeof m.weightKg === 'number')
      .sort((a, b) => b.date.localeCompare(a.date));
    const latestW = weightedMeas[0]?.weightKg ?? null;
    const baseW =
      weightedMeas.length > 1 ? weightedMeas[weightedMeas.length - 1].weightKg : null;
    const deltaW =
      latestW !== null && baseW !== null ? Math.round((latestW - baseW) * 10) / 10 : null;

    return { latest, prev, latestSets, prevSets, latestW, deltaW };
  }, [finishedSessions, state.measurements]);

  // Session chart points (duración, series, agotamiento)
  const sessionChartPoints = useMemo(() => {
    return [...finishedSessions]
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map((s) => {
        const label = formatDateShort(s.date);
        if (sessionChartMode === 'sets') {
          return { label, value: s.blocks.reduce((a, b) => a + b.sets.length, 0) };
        }
        if (sessionChartMode === 'duration') {
          return { label, value: s.durationMin ?? 0 };
        }
        if (sessionChartMode === 'effort') {
          return { label, value: getSessionAverageEffort(s) ?? 0 };
        }
        return { label, value: s.exhaustion ?? 0 };
      })
      .filter((p) => p.value > 0)
      .slice(-8);
  }, [finishedSessions, sessionChartMode]);

  const chartIsTime = exMap.get(chartExId)?.measureType === 'time';
  // De más vieja a más nueva.
  const chartHistory = useMemo(
    () => (chartExId ? getExerciseHistory(chartExId, state.sessions).reverse() : []),
    [chartExId, state.sessions]
  );
  // Sin peso (plancha, dominadas) solo tiene sentido contar repeticiones o segundos.
  const chartModes = useMemo<ChartMode[]>(() => {
    const weighted = chartHistory.some((h) => h.sets.some((s) => (s.weightKg ?? 0) > 0));
    if (!weighted) return ['reps'];
    return chartIsTime ? ['weight', 'reps'] : ['weight', '1rm', 'reps'];
  }, [chartHistory, chartIsTime]);
  const mode: ChartMode = chartModes.includes(chartMode) ? chartMode : 'reps';
  const modeLabel = (m: ChartMode) =>
    m === 'weight' ? pr.modeWeight : m === '1rm' ? pr.mode1rm : chartIsTime ? pr.modeSeconds : pr.modeReps;
  const chartUnit = mode !== 'reps' ? 'kg' : chartIsTime ? 's' : '';

  const selectedChartPoints = useMemo(() => {
    return chartHistory
      .map((entry) => {
        const label = formatDateShort(entry.session.date);
        if (mode === 'weight') {
          return {
            label,
            value: entry.sets.reduce((m, s) => Math.max(m, s.weightKg ?? 0), 0),
          };
        }
        if (mode === '1rm') {
          return {
            label,
            value: entry.sets.reduce(
              (m, s) => Math.max(m, estimate1RM(s.weightKg, s.reps)),
              0
            ),
          };
        }
        return {
          label,
          value: entry.sets.reduce((sum, s) => sum + (s.reps ?? s.durationSec ?? 0), 0),
        };
      })
      .filter((p) => p.value > 0);
  }, [chartHistory, mode]);

  /** Primera sesión contra la última del ejercicio elegido, en una línea. */
  const chartChange = useMemo(() => {
    if (selectedChartPoints.length < 2) return null;
    const unit = chartUnit ? ` ${chartUnit}` : '';
    const text = (v: number) => `${num(v)}${unit}`;
    const first = selectedChartPoints[0].value;
    const last = selectedChartPoints[selectedChartPoints.length - 1].value;
    const diff = Math.round((last - first) * 100) / 100;
    return {
      range: `${text(first)} → ${text(last)}`,
      delta: diff === 0 ? pr.noChange : `${diff > 0 ? '+' : ''}${text(diff)}`,
      up: diff > 0,
    };
  }, [selectedChartPoints, chartUnit, lang, pr]);

  // Listas largas: se muestran las primeras y el resto a pedido.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const limit = <T,>(key: string, list: T[]) => (expanded[key] ? list : list.slice(0, LIST_LIMIT));
  const moreButton = (key: string, total: number) =>
    total > LIST_LIMIT ? (
      <button
        type="button"
        className="more-toggle"
        aria-expanded={Boolean(expanded[key])}
        onClick={() => setExpanded((e) => ({ ...e, [key]: !e[key] }))}
      >
        {expanded[key] ? pr.showLess : pr.showAll(total)}
      </button>
    ) : null;

  const sortedRecords = useMemo(() => {
    return Object.values(records).sort((a, b) => b.best1RM - a.best1RM);
  }, [records]);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Permite volver a elegir el mismo archivo después de un error.
    e.target.value = '';
    if (!file) return;
    setImportStatus(null);
    const result = await importBackupFile(file, store, lang);
    if (result) setImportStatus(result);
  };

  // Detalle de sesión: de dónde sale y a dónde va una serie agregada a mano.
  const canAddSets = selectedSession !== null && selectedSession.id !== state.activeSessionId;
  const addingExercise = addingExerciseId ? exMap.get(addingExerciseId) : undefined;
  /** El store suma la serie al último bloque del ejercicio: ahí va el botón. */
  const lastBlockId = (session: Session, exerciseId: string) =>
    session.blocks.filter((b) => b.exerciseIds.includes(exerciseId)).at(-1)?.id;
  const addSetForm = (session: Session, exercise: Exercise) => {
    const here = session.blocks.flatMap((b) => b.sets.filter((st) => st.exerciseId === exercise.id));
    const last: LoggedSet | undefined =
      here.at(-1) ??
      getLastExercisePerformance(exercise.id, state.sessions, session.id)?.sets.at(-1);
    return (
      <AddSetForm
        key={exercise.id}
        language={lang}
        exercise={exercise}
        last={last}
        timestamp={session.endTime ?? session.startTime}
        onAdd={(set) => {
          store.addSetToSession(session.id, exercise.id, set);
          setAddingExerciseId(null);
        }}
        onCancel={() => setAddingExerciseId(null)}
      />
    );
  };

  return (
    <div className="stack-md">
      <div className="screen-header">
        <div>
          <h1 className="screen-title">{pr.title}</h1>
          <p className="screen-subtitle">{pr.subtitle}</p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-glass"
          onClick={() => {
            setImportStatus(null);
            setShowBackupSheet(true);
          }}
        >
          <Download size={15} /> {t.backup.button}
        </button>
      </div>

      {/* KPIs rápidos */}
      <div className="grid-3">
        <div className="solid-metric-box">
          <span className="font-bold" style={{ fontSize: 22 }}>
            {finishedSessions.length}
          </span>
          <span className="solid-unit">{pr.kpiSessions}</span>
        </div>
        <div className="solid-metric-box">
          <span className="font-bold" style={{ fontSize: 22 }}>
            {totalWeeklySets}
          </span>
          <span className="solid-unit">{pr.kpiWeeklySets}</span>
        </div>
        <div className="solid-metric-box">
          <span className="font-bold" style={{ fontSize: 22 }}>
            {sortedRecords.length}
          </span>
          <span className="solid-unit">{pr.kpiRecords}</span>
        </div>
      </div>

      {/* Comparaciones rápidas */}
      <div className="glass-card-compact stack-xs">
        <div className="section-label" style={{ margin: 0 }}>
          {pr.quickCompare}
        </div>
        <div className="grid-2">
          <div className="glass-soft" style={{ padding: '10px 11px' }}>
            <div className="text-xs text-muted">{pr.lastVsPrevious}</div>
            <div className="font-bold tabular" style={{ marginTop: 2 }}>
              {quickComparison.latest ? t.common.sets(quickComparison.latestSets) : '—'}
              {quickComparison.prev
                ? ` (${quickComparison.latestSets - quickComparison.prevSets >= 0 ? '+' : ''}${
                    quickComparison.latestSets - quickComparison.prevSets
                  })`
                : ''}
            </div>
            <div className="text-xs text-muted">
              {!quickComparison.latest
                ? pr.noSessions
                : quickComparison.latest.durationMin
                  ? `${quickComparison.latest.durationMin} min`
                  : pr.noDuration}
            </div>
          </div>
          <div className="glass-soft" style={{ padding: '10px 11px' }}>
            <div className="text-xs text-muted">{pr.weightVsStart}</div>
            <div className="font-bold tabular" style={{ marginTop: 2 }}>
              {quickComparison.latestW !== null
                ? `${formatNumber(quickComparison.latestW, lang)} kg`
                : '—'}
            </div>
            <div className="text-xs text-muted">
              {quickComparison.deltaW !== null
                ? pr.sinceStart(
                    `${quickComparison.deltaW > 0 ? '+' : ''}${formatNumber(quickComparison.deltaW, lang)}`
                  )
                : quickComparison.latestW !== null
                  ? pr.onlyOneMeasurement
                  : pr.noBaseline}
            </div>
          </div>
        </div>
      </div>

      <div className="desk-cols">
      <div className="desk-col">
      {/* Gráfico por ejercicio */}
      {trackedExercises.length > 0 && (
        <div className="glass-card stack-sm">
          <div className="font-bold">{pr.exerciseProgress}</div>
          <select
            className="select"
            aria-label={pr.exerciseProgress}
            value={chartExId}
            onChange={(e) => setChartExId(e.target.value)}
          >
            {trackedExercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name} ({t.muscles[ex.primaryMuscle]})
              </option>
            ))}
          </select>

          <div className="chip-row">
            {chartModes.map((m) => (
              <button
                key={m}
                type="button"
                className={`chip ${mode === m ? 'active' : ''}`}
                aria-pressed={mode === m}
                onClick={() => setChartMode(m)}
              >
                {modeLabel(m)}
              </button>
            ))}
          </div>

          {chartChange && (
            <div className="glass-soft row-between text-sm" style={{ padding: '10px 12px' }}>
              <span>
                <span className="text-xs text-muted" style={{ display: 'block' }}>
                  {pr.firstVsLast}
                </span>
                <span className="tabular font-bold">{chartChange.range}</span>
              </span>
              <span className={`badge ${chartChange.up ? 'badge-success' : 'badge-muted'}`}>
                {chartChange.delta}
              </span>
            </div>
          )}
          <MiniChart
            points={selectedChartPoints}
            unit={chartUnit}
            language={lang}
            accentColor={mode === '1rm' ? 'var(--chart-2)' : 'var(--chart-1)'}
            emptyText={t.common.noChartData}
            ariaLabel={[exMap.get(chartExId)?.name, modeLabel(mode), chartChange?.range]
              .filter(Boolean)
              .join(', ')}
          />
          {selectedChartPoints.length === 1 && (
            <p className="text-xs text-muted" style={{ margin: 0 }}>{pr.onePoint}</p>
          )}
          {mode === '1rm' && (
            <p className="text-xs text-muted" style={{ margin: 0 }}>{pr.oneRmHint}</p>
          )}
        </div>
      )}

      {/* Análisis automático */}
      <div className="glass-card stack-sm">
        <div className="row-center">
          <Sparkles size={17} color="var(--accent-primary)" />
          <span className="font-bold">{pr.autoAnalysis}</span>
        </div>

        {readyToProgress.length > 0 ? (
          <div className="stack-xs">
            <div className="text-xs text-muted">{pr.readyToIncrease}</div>
            {limit('ready', readyToProgress).map(({ ex, sug }) => (
              <div
                key={ex.id}
                className="glass-soft row-between"
                style={{ padding: '10px 12px', borderColor: 'var(--success-border)' }}
              >
                <div>
                  <div className="font-bold text-sm">{ex.name}</div>
                  <div className="text-xs text-muted">{sug.reason}</div>
                </div>
                <span className="badge badge-success">
                  <ArrowUpRight size={12} /> {fw(sug.recommendedWeightKg)}
                </span>
              </div>
            ))}
            {moreButton('ready', readyToProgress.length)}
          </div>
        ) : (
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            {pr.keepGoingHint}
          </p>
        )}

        {plateaus.length > 0 && (
          <div className="stack-xs">
            <div className="text-xs text-muted">{pr.plateauTitle}</div>
            {plateaus.map(({ exercise, last1RM }) => (
              <div
                key={exercise.id}
                className="glass-soft row-between"
                style={{ padding: '9px 12px', borderColor: 'var(--warning-border)' }}
              >
                <div className="row-center text-xs">
                  <AlertTriangle size={14} color="var(--warning)" />
                  <span>
                    <strong>{exercise.name}</strong> ({pr.est1rm(last1RM)})
                  </span>
                </div>
                <span className="badge badge-warning">{pr.review}</span>
              </div>
            ))}
          </div>
        )}

        {highVolumeMuscles.length > 0 && (
          <div
            className="glass-soft text-xs"
            style={{
              padding: '9px 12px',
              borderColor: 'var(--danger-border)',
              background: 'var(--danger-bg)',
              color: 'var(--danger)',
            }}
          >
            {pr.highVolume}{' '}
            <strong>
              {highVolumeMuscles.map((m) => `${t.muscles[m.muscle]} (${m.sets})`).join(', ')}
            </strong>
            .
          </div>
        )}

        {pendingConfirmCount > 0 && (
          <div
            className="glass-soft row-between"
            style={{
              padding: '9px 12px',
              borderColor: 'var(--warning-border)',
              background: 'var(--warning-bg)',
            }}
          >
            <div className="row-center text-xs" style={{ color: 'var(--warning)' }}>
              <AlertCircle size={15} />
              <span>
                {pr.pendingConfirmBefore}
                <strong>{pendingConfirmCount}</strong>
                {pr.pendingConfirmAfter}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Series semanales por músculo */}
      <div className="glass-card stack-sm">
        <div className="row-between">
          <div className="font-bold">{pr.weeklyMuscles}</div>
          <span className="text-xs text-muted">{pr.hypertrophyTarget}</span>
        </div>

        <div className="stack-xs">
          {weeklyMuscles.map((item) => {
            const pct = Math.min(100, (item.sets / 20) * 100);
            const tone =
              item.sets > 20 ? 'danger' : item.sets >= 10 ? 'success' : item.sets >= 6 ? '' : 'warning';
            return (
              <div key={item.muscle} className="stack-xs" style={{ gap: 4 }}>
                <div className="row-between text-xs">
                  <span className="font-bold">{t.muscles[item.muscle]}</span>
                  <span className="tabular text-secondary">
                    <strong>{t.common.sets(item.sets)}</strong>
                    {item.avgRir !== null ? pr.avgRir(item.avgRir) : ''}
                  </span>
                </div>
                <div className="bar-track">
                  <div className={`bar-fill ${tone}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          {weeklyMuscles.length === 0 && (
            <p className="text-xs text-muted">{pr.noSetsThisWeek}</p>
          )}
        </div>
      </div>

      </div>
      <div className="desk-col">
      {/* Gráfico por sesión (duración, agotamiento, series) */}
      {finishedSessions.length > 0 && (
        <div className="glass-card stack-sm">
          <div className="font-bold">{pr.sessionTrends}</div>
          <div className="chip-row">
            {(['sets', 'duration', 'exhaustion', 'effort'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`chip ${sessionChartMode === m ? 'active' : ''}`}
                aria-pressed={sessionChartMode === m}
                onClick={() => setSessionChartMode(m)}
              >
                {m === 'sets'
                  ? pr.modeSets
                  : m === 'duration'
                    ? pr.modeDuration
                    : m === 'exhaustion'
                      ? pr.modeExhaustion
                      : pr.modeEffort}
              </button>
            ))}
          </div>
          {sessionChartMode === 'effort' && (
            <p className="text-xs text-muted" style={{ margin: 0 }}>
              {pr.effortChartHint}
            </p>
          )}
          <MiniChart
            points={sessionChartPoints}
            unit={
              sessionChartMode === 'duration'
                ? 'min'
                : sessionChartMode === 'exhaustion' || sessionChartMode === 'effort'
                  ? '/10'
                  : ''
            }
            accentColor={
              sessionChartMode === 'exhaustion'
                ? 'var(--chart-amber)'
                : sessionChartMode === 'effort'
                  ? 'var(--chart-pink)'
                  : 'var(--chart-green)'
            }
            emptyText={t.common.noChartData}
            language={lang}
            ariaLabel={`${pr.sessionTrends}: ${sessionChartPoints
              .map((p) => `${p.label} ${num(p.value)}`)
              .join(', ')}`}
          />
        </div>
      )}

      {/* Muro de récords */}
      <div className="glass-card stack-sm">
        <div className="row-center">
          <Award size={18} color="var(--success)" />
          <span className="font-bold">{pr.recordsTitle}</span>
        </div>
        <p className="text-xs text-muted" style={{ margin: 0 }}>
          {sortedRecords.length === 0 ? pr.noRecords : pr.oneRmHint}
        </p>

        {sortedRecords.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>{pr.thExercise}</th>
              <th>{pr.thBest}</th>
              <th>{pr.th1rm}</th>
            </tr>
          </thead>
          <tbody>
            {limit('records', sortedRecords).map((rec) => {
              const ex = exMap.get(rec.exerciseId);
              if (!ex) return null;
              return (
                <tr key={rec.exerciseId}>
                  <td>
                    <div className="font-bold">{ex.name}</div>
                    <div className="text-xs text-muted">{formatDateShort(rec.bestWeightDate)}</div>
                  </td>
                  <td>
                    <span className="solid-metric-pill text-xs">
                      {fw(rec.bestWeightKg)}
                      {rec.bestWeightReps > 0 ? ` × ${rec.bestWeightReps}` : ''}
                    </span>
                  </td>
                  <td className="font-bold" style={{ color: 'var(--accent-primary)' }}>
                    {rec.best1RM > 0 ? `${num(rec.best1RM)} kg` : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        )}
        {moreButton('records', sortedRecords.length)}
      </div>

      {/* Historial de sesiones */}
      <div className="glass-card stack-sm">
        <div className="font-bold">{pr.history}</div>
        <div className="stack-xs">
          {limit('history', state.sessions).map((ses) => {
            const setsCount = ses.blocks.reduce((a, b) => a + b.sets.length, 0);
            const unconfirmed = ses.blocks.reduce(
              (a, b) => a + b.sets.filter((st) => st.toConfirm).length,
              0
            );
            const avgEffort = getSessionAverageEffort(ses);
            return (
              <button
                key={ses.id}
                type="button"
                className="glass-soft"
                style={{ padding: '11px 12px', textAlign: 'left', width: '100%' }}
                onClick={() => openSession(ses.id)}
              >
                <div className="row-between">
                  <span className="font-bold text-sm">{ses.routineDayName}</span>
                  <span className="text-xs text-muted">{formatDateShort(ses.date)}</span>
                </div>
                <div className="chip-row" style={{ marginTop: 6 }}>
                  {ses.id === state.activeSessionId && (
                    <span className="badge badge-success">{t.nav.liveSession}</span>
                  )}
                  <span className="badge badge-info">{t.common.sets(setsCount)}</span>
                  {ses.durationMin && (
                    <span className="badge badge-muted">
                      <Clock size={11} /> {ses.durationMin} min
                    </span>
                  )}
                  {ses.exhaustion !== null && (
                    <span className="badge badge-muted">{pr.exhaustionShort(ses.exhaustion)}</span>
                  )}
                  {avgEffort !== null && (
                    <span className="badge badge-muted">
                      {pr.effortShort(formatNumber(avgEffort, lang))}
                    </span>
                  )}
                  {unconfirmed > 0 && (
                    <span className="badge badge-warning">{pr.toConfirmCount(unconfirmed)}</span>
                  )}
                </div>
              </button>
            );
          })}
          {moreButton('history', state.sessions.length)}
          {state.sessions.length === 0 && (
            <p className="text-xs text-muted" style={{ margin: 0 }}>{pr.noHistory}</p>
          )}
        </div>
      </div>

      </div>
      </div>

      {/* SHEET: DETALLE DE SESIÓN (CON EDICIÓN DIRECTA DE SERIES A CONFIRMAR) */}
      <BottomSheet
        closeLabel={t.common.close}
        open={Boolean(selectedSession)}
        title={selectedSession ? selectedSession.routineDayName : ''}
        onClose={() => openSession(null)}
      >
        {selectedSession && (
          <div className="stack-md">
            <div className="text-xs text-muted">{formatDateLong(selectedSession.date, lang)}</div>
            <div className="chip-row">
              {selectedSession.durationMin && (
                <span className="badge badge-info">{selectedSession.durationMin} min</span>
              )}
              {selectedSession.exhaustion !== null && (
                <span className="badge badge-muted">
                  {pr.exhaustionFull(selectedSession.exhaustion)}
                </span>
              )}
              {selectedSession.sleepQuality !== null && (
                <span className="badge badge-muted">{pr.sleep(selectedSession.sleepQuality)}</span>
              )}
              {typeof selectedSession.ateBefore === 'boolean' && (
                <span className="badge badge-muted">
                  {selectedSession.ateBefore ? pr.ateBefore : pr.fasted}
                </span>
              )}
              {selectedSession.wheyTiming && (
                <span className="badge badge-success">
                  {pr.wheyBadge(t.whey[selectedSession.wheyTiming] ?? selectedSession.wheyTiming)}
                </span>
              )}
            </div>

            {selectedSession.notes && (
              <div className="glass-soft text-xs text-secondary" style={{ padding: '10px 12px' }}>
                {selectedSession.notes}
              </div>
            )}

            <div className="stack-xs">
              <div className="section-label">{pr.blocksInOrder}</div>
              <div className="text-xs text-muted">
                {t.setEditor.hint}
                {canAddSets ? ` ${pr.moveSetHint}` : ''}
              </div>
              {selectedSession.blocks.map((block, idx) => (
                <div key={block.id} className="glass-soft stack-xs" style={{ padding: '10px 12px' }}>
                  <div className="row-between">
                    <span className="font-bold text-sm">
                      {idx + 1}.{' '}
                      {block.mode === 'circuit'
                        ? pr.circuitRounds(block.rounds ?? 0)
                        : exMap.get(block.exerciseIds[0])?.name}
                    </span>
                    <span className="text-xs text-muted">{t.common.sets(block.sets.length)}</span>
                  </div>
                  {(typeof block.effort === 'number' || block.enjoyment) && (
                    <div className="chip-row">
                      {typeof block.effort === 'number' && (
                        <span className="solid-metric-pill text-xs" title={t.effort[block.effort]}>
                          {t.common.effortOutOf10(block.effort)}
                        </span>
                      )}
                      {block.enjoyment && (
                        <span
                          className={`badge ${
                            block.enjoyment === 'liked'
                              ? 'badge-success'
                              : block.enjoyment === 'disliked'
                                ? 'badge-danger'
                                : 'badge-muted'
                          }`}
                        >
                          {t.enjoyment[block.enjoyment]}
                        </span>
                      )}
                    </div>
                  )}
                  {block.sets.map((st) => {
                    const ex = exMap.get(st.exerciseId);
                    const isTime = ex?.measureType === 'time';
                    const isEditing = editingSetId === st.id;
                    return (
                      <div key={st.id} className="stack-xs">
                        <button
                          type="button"
                          className="set-row text-sm tabular"
                          aria-expanded={isEditing}
                          onClick={() => {
                            setAddingExerciseId(null);
                            setPickingExercise(false);
                            setEditingSetId(isEditing ? null : st.id);
                          }}
                        >
                          <span>
                            {block.mode === 'circuit' ? `${ex?.name} · ` : ''}S{st.setNumber}:{' '}
                            <strong>
                              {isTime
                                ? `${st.durationSec ?? '?'}s`
                                : `${fw(st.weightKg)} × ${st.reps ?? '?'}`}
                            </strong>
                          </span>
                          <span className="row-center">
                            {st.toConfirm && (
                              <span className="badge badge-warning">{t.common.toConfirm}</span>
                            )}
                            <Pencil size={15} aria-hidden="true" />
                          </span>
                        </button>
                        {isEditing && (
                          <SetEditor
                            store={store}
                            language={lang}
                            sessionId={selectedSession.id}
                            block={block}
                            set={st}
                            exercise={ex}
                            onDone={() => setEditingSetId(null)}
                          />
                        )}
                      </div>
                    );
                  })}
                  {canAddSets &&
                    [...new Set(block.exerciseIds)].map((exId) => {
                      const ex = exMap.get(exId);
                      if (!ex || lastBlockId(selectedSession, exId) !== block.id) return null;
                      if (addingExerciseId === exId) return addSetForm(selectedSession, ex);
                      return (
                        <button
                          key={exId}
                          type="button"
                          className="btn btn-sm btn-glass btn-full"
                          style={{ minHeight: 44, whiteSpace: 'normal' }}
                          aria-label={pr.addSetTo(ex.name)}
                          onClick={() => {
                            setEditingSetId(null);
                            setPickingExercise(false);
                            setAddingExerciseId(exId);
                          }}
                        >
                          <Plus size={16} />{' '}
                          {block.mode === 'circuit' ? pr.addSetTo(ex.name) : pr.addSet}
                        </button>
                      );
                    })}
                </div>
              ))}

              {/* Un ejercicio que no estaba en la sesión */}
              {canAddSets && addingExercise && !lastBlockId(selectedSession, addingExercise.id) && (
                <div className="glass-soft" style={{ padding: '10px 12px' }}>
                  {addSetForm(selectedSession, addingExercise)}
                </div>
              )}
              {canAddSets &&
                (pickingExercise ? (
                  <div className="glass-soft" style={{ padding: '10px 12px' }}>
                    <ExercisePicker
                      language={lang}
                      exercises={state.exercises}
                      onPick={(id) => {
                        setPickingExercise(false);
                        setAddingExerciseId(id);
                      }}
                      onCancel={() => setPickingExercise(false)}
                    />
                  </div>
                ) : (
                  !addingExerciseId && (
                    <button
                      type="button"
                      className="btn btn-glass btn-full"
                      onClick={() => {
                        setEditingSetId(null);
                        setPickingExercise(true);
                      }}
                    >
                      <Plus size={18} /> {pr.addExercise}
                    </button>
                  )
                ))}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* SHEET: RESPALDO LOCAL JSON */}
      <BottomSheet
        closeLabel={t.common.close}
        open={showBackupSheet}
        title={t.backup.title}
        onClose={() => setShowBackupSheet(false)}
      >
        <div className="stack-md">
          <p className="text-sm text-secondary" style={{ margin: 0 }}>
            {t.backup.intro}
          </p>

          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            onClick={store.exportBackupJson}
          >
            <Download size={18} /> {t.backup.export}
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
            <Upload size={18} /> {t.backup.import}
          </button>

          {importStatus && (
            <div
              className="glass-soft text-xs font-bold"
              role="status"
              style={{
                padding: '10px 12px',
                color: importStatus.ok ? 'var(--success)' : 'var(--danger)',
              }}
            >
              {importStatus.message}
            </div>
          )}

          <div className="divider" />

          <button
            type="button"
            className="btn btn-sm btn-danger btn-full"
            onClick={() => {
              if (window.confirm(t.backup.resetConfirm)) {
                store.resetToSeed();
                setShowBackupSheet(false);
              }
            }}
          >
            <RotateCcw size={15} /> {t.backup.reset}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
