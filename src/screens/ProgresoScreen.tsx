import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Award,
  Check,
  Clock,
  Download,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { MiniChart } from '../components/MiniChart';
import type { GymStore } from '../store/useGymStore';
import {
  MUSCLE_LABELS,
  computeExerciseRecords,
  computeExerciseSuggestion,
  detectPlateauExercises,
  estimate1RM,
  formatDateLong,
  formatDateShort,
  formatWeight,
  getExerciseHistory,
  getWeeklySetsByMuscle,
} from '../utils/calculations';

interface ProgresoScreenProps {
  store: GymStore;
}

export function ProgresoScreen({ store }: ProgresoScreenProps) {
  const { state } = store;
  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises]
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

  const [chartExId, setChartExId] = useState<string>(trackedExercises[0]?.id ?? '');
  const [chartMode, setChartMode] = useState<'weight' | '1rm' | 'reps'>('weight');
  const [sessionChartMode, setSessionChartMode] = useState<'sets' | 'duration' | 'exhaustion'>('sets');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [showBackupSheet, setShowBackupSheet] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline confirm editor inside Session Detail
  const [editingSet, setEditingSet] = useState<{
    sessionId: string;
    setId: string;
    weight: string;
    repsOrTime: string;
    isTime: boolean;
  } | null>(null);

  useEffect(() => {
    if (trackedExercises.length > 0 && !trackedExercises.some((e) => e.id === chartExId)) {
      setChartExId(trackedExercises[0].id);
    }
  }, [trackedExercises, chartExId]);

  const selectedSession = useMemo(
    () => (selectedSessionId ? state.sessions.find((s) => s.id === selectedSessionId) ?? null : null),
    [selectedSessionId, state.sessions]
  );

  // Automatic analysis: ready to progress, plateaus, muscle alerts, pending confirmations
  const readyToProgress = useMemo(() => {
    return trackedExercises
      .map((ex) => ({ ex, sug: computeExerciseSuggestion(ex, state.sessions) }))
      .filter((item) => item.sug.action === 'increase');
  }, [trackedExercises, state.sessions]);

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
    const sorted = [...state.sessions].sort((a, b) => b.startTime.localeCompare(a.startTime));
    const latest = sorted[0];
    const prev = sorted[1];
    const latestSets = latest ? latest.blocks.reduce((a, b) => a + b.sets.length, 0) : 0;
    const prevSets = prev ? prev.blocks.reduce((a, b) => a + b.sets.length, 0) : 0;

    const weightedMeas = [...state.measurements]
      .filter((m) => m.weightKg !== null)
      .sort((a, b) => b.date.localeCompare(a.date));
    const latestW = weightedMeas[0]?.weightKg ?? null;
    const baseW = weightedMeas[weightedMeas.length - 1]?.weightKg ?? null;
    const deltaW =
      latestW !== null && baseW !== null ? Math.round((latestW - baseW) * 10) / 10 : null;

    return { latest, prev, latestSets, prevSets, latestW, deltaW };
  }, [state.sessions, state.measurements]);

  // Session chart points (duración, series, agotamiento)
  const sessionChartPoints = useMemo(() => {
    return [...state.sessions]
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .slice(-8)
      .map((s) => {
        const label = formatDateShort(s.date);
        if (sessionChartMode === 'sets') {
          return { label, value: s.blocks.reduce((a, b) => a + b.sets.length, 0) };
        }
        if (sessionChartMode === 'duration') {
          return { label, value: s.durationMin ?? 0 };
        }
        return { label, value: s.exhaustion ?? 0 };
      })
      .filter((p) => p.value > 0);
  }, [state.sessions, sessionChartMode]);

  const selectedChartPoints = useMemo(() => {
    if (!chartExId) return [];
    const hist = getExerciseHistory(chartExId, state.sessions);
    return [...hist]
      .reverse()
      .map((entry) => {
        const label = formatDateShort(entry.session.date);
        if (chartMode === 'weight') {
          return {
            label,
            value: entry.sets.reduce((m, s) => Math.max(m, s.weightKg ?? 0), 0),
          };
        }
        if (chartMode === '1rm') {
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
  }, [chartExId, chartMode, state.sessions]);

  const sortedRecords = useMemo(() => {
    return Object.values(records).sort((a, b) => b.best1RM - a.best1RM);
  }, [records]);

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const res = store.importBackupJson(text);
      setImportStatus(
        res.ok ? 'Respaldo restaurado correctamente.' : res.error ?? 'Error al importar.'
      );
    };
    reader.readAsText(file);
  };

  const handleSaveInlineConfirm = () => {
    if (!editingSet) return;
    const w =
      editingSet.weight.trim() === '' ? null : Number(editingSet.weight.replace(',', '.'));
    const v =
      editingSet.repsOrTime.trim() === '' ? null : Number(editingSet.repsOrTime.replace(',', '.'));
    store.updateLoggedSet(editingSet.sessionId, editingSet.setId, {
      weightKg: w !== null && !Number.isNaN(w) ? w : null,
      ...(editingSet.isTime
        ? { durationSec: v !== null && !Number.isNaN(v) ? v : null }
        : { reps: v !== null && !Number.isNaN(v) ? v : null }),
      toConfirm: false,
      toConfirmReason: undefined,
    });
    setEditingSet(null);
  };

  return (
    <div className="stack-md">
      <div className="screen-header">
        <div>
          <h1 className="screen-title">Progreso</h1>
          <p className="screen-subtitle">Récords, 1RM estimado y volumen semanal</p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-glass"
          onClick={() => {
            setImportStatus(null);
            setShowBackupSheet(true);
          }}
        >
          <Download size={15} /> Respaldo
        </button>
      </div>

      {/* KPIs rápidos */}
      <div className="grid-3">
        <div className="solid-metric-box">
          <span className="font-bold" style={{ fontSize: 22 }}>
            {state.sessions.length}
          </span>
          <span className="solid-unit">Sesiones</span>
        </div>
        <div className="solid-metric-box">
          <span className="font-bold" style={{ fontSize: 22 }}>
            {totalWeeklySets}
          </span>
          <span className="solid-unit">Series / sem</span>
        </div>
        <div className="solid-metric-box">
          <span className="font-bold" style={{ fontSize: 22 }}>
            {sortedRecords.length}
          </span>
          <span className="solid-unit">Récords</span>
        </div>
      </div>

      {/* Comparaciones rápidas */}
      <div className="glass-card-compact stack-xs">
        <div className="section-label" style={{ margin: 0 }}>
          Comparaciones rápidas
        </div>
        <div className="grid-2">
          <div className="glass-soft" style={{ padding: '10px 11px' }}>
            <div className="text-xs text-muted">Última vs anterior</div>
            <div className="font-bold tabular" style={{ marginTop: 2 }}>
              {quickComparison.latestSets} series{' '}
              {quickComparison.prev
                ? `(${quickComparison.latestSets - quickComparison.prevSets >= 0 ? '+' : ''}${
                    quickComparison.latestSets - quickComparison.prevSets
                  })`
                : ''}
            </div>
            <div className="text-xs text-muted">
              {quickComparison.latest?.durationMin
                ? `${quickComparison.latest.durationMin} min`
                : 'Sin duración'}
            </div>
          </div>
          <div className="glass-soft" style={{ padding: '10px 11px' }}>
            <div className="text-xs text-muted">Peso vs inicio 2023</div>
            <div className="font-bold tabular" style={{ marginTop: 2 }}>
              {quickComparison.latestW !== null
                ? `${quickComparison.latestW.toFixed(1).replace('.', ',')} kg`
                : '—'}
            </div>
            <div className="text-xs text-muted">
              {quickComparison.deltaW !== null
                ? `${quickComparison.deltaW > 0 ? '+' : ''}${quickComparison.deltaW
                    .toFixed(1)
                    .replace('.', ',')} kg desde base`
                : 'Sin base'}
            </div>
          </div>
        </div>
      </div>

      {/* Análisis automático */}
      <div className="glass-card stack-sm">
        <div className="row-center">
          <Sparkles size={17} color="var(--accent-primary)" />
          <span className="font-bold">Análisis automático</span>
        </div>

        {readyToProgress.length > 0 ? (
          <div className="stack-xs">
            <div className="text-xs text-muted">Listos para subir peso en la próxima sesión</div>
            {readyToProgress.map(({ ex, sug }) => (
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
                  <ArrowUpRight size={12} /> {formatWeight(sug.recommendedWeightKg)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            Seguí completando todas las series al tope de repeticiones para recibir alertas de
            subida de peso.
          </p>
        )}

        {plateaus.length > 0 && (
          <div className="stack-xs">
            <div className="text-xs text-muted">Posible estancamiento (3+ sesiones sin subir 1RM)</div>
            {plateaus.map(({ exercise, last1RM }) => (
              <div
                key={exercise.id}
                className="glass-soft row-between"
                style={{ padding: '9px 12px', borderColor: 'var(--warning-border)' }}
              >
                <div className="row-center text-xs">
                  <AlertTriangle size={14} color="var(--warning)" />
                  <span>
                    <strong>{exercise.name}</strong> (1RM est. {last1RM} kg)
                  </span>
                </div>
                <span className="badge badge-warning">Revisar</span>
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
            Volumen semanal alto (&gt;20 series) en:{' '}
            <strong>
              {highVolumeMuscles.map((m) => `${MUSCLE_LABELS[m.muscle]} (${m.sets})`).join(', ')}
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
                Tenés <strong>{pendingConfirmCount}</strong> series marcadas “a confirmar”. Tocá
                cualquier sesión abajo o en Ejercicios para confirmarlas.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Series semanales por músculo */}
      <div className="glass-card stack-sm">
        <div className="row-between">
          <div className="font-bold">Series por músculo (última semana)</div>
          <span className="text-xs text-muted">Meta hipertrofia: 10–20</span>
        </div>

        <div className="stack-xs">
          {weeklyMuscles.map((item) => {
            const pct = Math.min(100, (item.sets / 20) * 100);
            const tone =
              item.sets > 20 ? 'danger' : item.sets >= 10 ? 'success' : item.sets >= 6 ? '' : 'warning';
            return (
              <div key={item.muscle} className="stack-xs" style={{ gap: 4 }}>
                <div className="row-between text-xs">
                  <span className="font-bold">{MUSCLE_LABELS[item.muscle]}</span>
                  <span className="tabular text-secondary">
                    <strong>{item.sets}</strong> series
                    {item.avgRir !== null ? ` · RIR prom ${item.avgRir}` : ''}
                  </span>
                </div>
                <div className="bar-track">
                  <div className={`bar-fill ${tone}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          {weeklyMuscles.length === 0 && (
            <p className="text-xs text-muted">Aún no hay series registradas esta semana.</p>
          )}
        </div>
      </div>

      {/* Gráfico por ejercicio */}
      {trackedExercises.length > 0 && (
        <div className="glass-card stack-sm">
          <div className="font-bold">Progreso por ejercicio</div>
          <select
            className="select"
            value={chartExId}
            onChange={(e) => setChartExId(e.target.value)}
          >
            {trackedExercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name} ({MUSCLE_LABELS[ex.primaryMuscle]})
              </option>
            ))}
          </select>

          <div className="chip-row">
            {(['weight', '1rm', 'reps'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`chip ${chartMode === m ? 'active' : ''}`}
                onClick={() => setChartMode(m)}
              >
                {m === 'weight' ? 'Peso trabajo' : m === '1rm' ? '1RM estimado' : 'Reps totales'}
              </button>
            ))}
          </div>

          <MiniChart
            points={selectedChartPoints}
            unit={chartMode === 'reps' ? '' : 'kg'}
            accentColor={chartMode === '1rm' ? '#818cf8' : '#38bdf8'}
          />
        </div>
      )}

      {/* Gráfico por sesión (duración, agotamiento, series) */}
      {state.sessions.length > 0 && (
        <div className="glass-card stack-sm">
          <div className="font-bold">Evolución por sesión</div>
          <div className="chip-row">
            {(['sets', 'duration', 'exhaustion'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`chip ${sessionChartMode === m ? 'active' : ''}`}
                onClick={() => setSessionChartMode(m)}
              >
                {m === 'sets' ? 'Series' : m === 'duration' ? 'Duración (min)' : 'Agotamiento'}
              </button>
            ))}
          </div>
          <MiniChart
            points={sessionChartPoints}
            unit={sessionChartMode === 'duration' ? 'm' : sessionChartMode === 'exhaustion' ? '/10' : ''}
            accentColor={sessionChartMode === 'exhaustion' ? '#fbbf24' : '#34d399'}
          />
        </div>
      )}

      {/* Muro de récords */}
      <div className="glass-card stack-sm">
        <div className="row-center">
          <Award size={18} color="var(--success)" />
          <span className="font-bold">Récords y 1RM estimado</span>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Ejercicio</th>
              <th>Mejor</th>
              <th>1RM est.</th>
            </tr>
          </thead>
          <tbody>
            {sortedRecords.map((rec) => {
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
                      {formatWeight(rec.bestWeightKg)}
                      {rec.bestWeightReps > 0 ? ` × ${rec.bestWeightReps}` : ''}
                    </span>
                  </td>
                  <td className="font-bold" style={{ color: 'var(--accent-primary)' }}>
                    {rec.best1RM > 0 ? `${rec.best1RM} kg` : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Historial de sesiones */}
      <div className="glass-card stack-sm">
        <div className="font-bold">Historial de sesiones</div>
        <div className="stack-xs">
          {state.sessions.map((ses) => {
            const setsCount = ses.blocks.reduce((a, b) => a + b.sets.length, 0);
            const unconfirmed = ses.blocks.reduce(
              (a, b) => a + b.sets.filter((st) => st.toConfirm).length,
              0
            );
            return (
              <button
                key={ses.id}
                type="button"
                className="glass-soft"
                style={{ padding: '11px 12px', textAlign: 'left', width: '100%' }}
                onClick={() => {
                  setEditingSet(null);
                  setSelectedSessionId(ses.id);
                }}
              >
                <div className="row-between">
                  <span className="font-bold text-sm">{ses.routineDayName}</span>
                  <span className="text-xs text-muted">{formatDateShort(ses.date)}</span>
                </div>
                <div className="chip-row" style={{ marginTop: 6 }}>
                  <span className="badge badge-info">{setsCount} series</span>
                  {ses.durationMin && (
                    <span className="badge badge-muted">
                      <Clock size={11} /> {ses.durationMin} min
                    </span>
                  )}
                  {ses.exhaustion !== null && (
                    <span className="badge badge-muted">Agot. {ses.exhaustion}/10</span>
                  )}
                  {unconfirmed > 0 && (
                    <span className="badge badge-warning">{unconfirmed} a confirmar</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* SHEET: DETALLE DE SESIÓN (CON EDICIÓN DIRECTA DE SERIES A CONFIRMAR) */}
      <BottomSheet
        open={Boolean(selectedSession)}
        title={selectedSession ? selectedSession.routineDayName : ''}
        onClose={() => {
          setSelectedSessionId(null);
          setEditingSet(null);
        }}
      >
        {selectedSession && (
          <div className="stack-md">
            <div className="text-xs text-muted">{formatDateLong(selectedSession.date)}</div>
            <div className="chip-row">
              {selectedSession.durationMin && (
                <span className="badge badge-info">{selectedSession.durationMin} min</span>
              )}
              {selectedSession.exhaustion !== null && (
                <span className="badge badge-muted">Agotamiento {selectedSession.exhaustion}/10</span>
              )}
              {selectedSession.sleepQuality !== null && (
                <span className="badge badge-muted">Sueño {selectedSession.sleepQuality}/10</span>
              )}
              <span className="badge badge-muted">
                {selectedSession.ateBefore === false ? 'En ayunas' : 'Comió antes'}
              </span>
              {selectedSession.wheyTiming && (
                <span className="badge badge-success">Whey: {selectedSession.wheyTiming}</span>
              )}
            </div>

            {selectedSession.notes && (
              <div className="glass-soft text-xs text-secondary" style={{ padding: '10px 12px' }}>
                {selectedSession.notes}
              </div>
            )}

            <div className="stack-xs">
              <div className="section-label">Bloques en el orden real</div>
              {selectedSession.blocks.map((block, idx) => (
                <div key={block.id} className="glass-soft stack-xs" style={{ padding: '10px 12px' }}>
                  <div className="row-between">
                    <span className="font-bold text-sm">
                      {idx + 1}.{' '}
                      {block.mode === 'circuit'
                        ? `Circuito (${block.rounds} vueltas)`
                        : exMap.get(block.exerciseIds[0])?.name}
                    </span>
                    <span className="text-xs text-muted">{block.sets.length} series</span>
                  </div>
                  {block.sets.map((st) => {
                    const ex = exMap.get(st.exerciseId);
                    const isTime = ex?.measureType === 'time';
                    const isEditing = editingSet?.setId === st.id;
                    return (
                      <div key={st.id} className="stack-xs">
                        <div className="row-between text-xs tabular">
                          <span>
                            {block.mode === 'circuit' ? `${ex?.name} · ` : ''}S{st.setNumber}:{' '}
                            <strong>
                              {isTime
                                ? `${st.durationSec ?? '?'}s`
                                : `${formatWeight(st.weightKg)} × ${st.reps ?? '?'}`}
                            </strong>
                          </span>
                          {st.toConfirm && (
                            <button
                              type="button"
                              className="badge badge-warning"
                              onClick={() =>
                                setEditingSet({
                                  sessionId: selectedSession.id,
                                  setId: st.id,
                                  weight: st.weightKg !== null ? String(st.weightKg) : '',
                                  repsOrTime: isTime
                                    ? st.durationSec !== null
                                      ? String(st.durationSec)
                                      : ''
                                    : st.reps !== null
                                      ? String(st.reps)
                                      : '',
                                  isTime: Boolean(isTime),
                                })
                              }
                            >
                              Confirmar
                            </button>
                          )}
                        </div>
                        {isEditing && editingSet && (
                          <div className="grid-3">
                            <input
                              inputMode="decimal"
                              className="input"
                              placeholder="Peso kg"
                              value={editingSet.weight}
                              onChange={(e) =>
                                setEditingSet({ ...editingSet, weight: e.target.value })
                              }
                            />
                            <input
                              inputMode="decimal"
                              className="input"
                              placeholder={editingSet.isTime ? 'Seg' : 'Reps'}
                              value={editingSet.repsOrTime}
                              onChange={(e) =>
                                setEditingSet({ ...editingSet, repsOrTime: e.target.value })
                              }
                            />
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={handleSaveInlineConfirm}
                            >
                              <Check size={15} /> OK
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* SHEET: RESPALDO LOCAL JSON */}
      <BottomSheet
        open={showBackupSheet}
        title="Respaldo de datos locales"
        onClose={() => setShowBackupSheet(false)}
      >
        <div className="stack-md">
          <p className="text-sm text-secondary" style={{ margin: 0 }}>
            Todos tus datos se guardan localmente en este dispositivo. Exportá un respaldo JSON
            cuando quieras para no perder historial ni mediciones.
          </p>

          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            onClick={store.exportBackupJson}
          >
            <Download size={18} /> Exportar respaldo (.json)
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={handleFileImport}
          />
          <button
            type="button"
            className="btn btn-glass btn-full"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={18} /> Importar respaldo (.json)
          </button>

          {importStatus && (
            <div
              className="glass-soft text-xs font-bold"
              style={{ padding: '10px 12px', color: 'var(--accent-primary)' }}
            >
              {importStatus}
            </div>
          )}

          <div className="divider" />

          <button
            type="button"
            className="btn btn-sm btn-danger btn-full"
            onClick={() => {
              if (window.confirm('¿Restablecer a los datos iniciales del plan del 7/12/2026?')) {
                store.resetToSeed();
                setShowBackupSheet(false);
              }
            }}
          >
            <RotateCcw size={15} /> Restablecer datos iniciales del plan
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
