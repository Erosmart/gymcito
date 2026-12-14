import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Check,
  Plus,
  Search,
  TrendingUp,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { MiniChart } from '../components/MiniChart';
import type { GymStore } from '../store/useGymStore';
import type { EquipmentType, Exercise, MeasureType, MuscleGroup } from '../types/gym';
import {
  EQUIPMENT_LABELS,
  MUSCLE_LABELS,
  RIR_OPTIONS,
  computeExerciseRecords,
  computeExerciseSuggestion,
  estimate1RM,
  formatDateShort,
  formatWeight,
  getExerciseHistory,
} from '../utils/calculations';

interface EjerciciosScreenProps {
  store: GymStore;
}

export function EjerciciosScreen({ store }: EjerciciosScreenProps) {
  const { state } = store;
  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises]
  );
  const records = useMemo(() => computeExerciseRecords(state.sessions), [state.sessions]);

  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroup | 'all'>('all');
  const [onlyToConfirm, setOnlyToConfirm] = useState(false);
  const [selectedExId, setSelectedExId] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<'weight' | '1rm' | 'reps'>('weight');

  // Inline confirm edit state
  const [confirmingSet, setConfirmingSet] = useState<{
    sessionId: string;
    setId: string;
    weight: string;
    repsOrTime: string;
    isTime: boolean;
  } | null>(null);

  // Add custom exercise sheet
  const [showNewSheet, setShowNewSheet] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState<MuscleGroup>('espalda');
  const [newEquip, setNewEquip] = useState<EquipmentType>('maquina');
  const [newMeasure, setNewMeasure] = useState<MeasureType>('reps');

  // Precompute metadata per exercise so we don't rescan sessions repeatedly inside render
  const exerciseMeta = useMemo(() => {
    const meta = new Map<string, { sessionsCount: number; hasConfirm: boolean; hasPain: boolean }>();
    for (const ex of state.exercises) {
      const hist = getExerciseHistory(ex.id, state.sessions);
      meta.set(ex.id, {
        sessionsCount: hist.length,
        hasConfirm: hist.some((h) => h.sets.some((s) => s.toConfirm)),
        hasPain: hist.some((h) => h.sets.some((s) => s.fatigue === 'pain')),
      });
    }
    return meta;
  }, [state.exercises, state.sessions]);

  const confirmExerciseCount = useMemo(
    () => Array.from(exerciseMeta.values()).filter((m) => m.hasConfirm).length,
    [exerciseMeta]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.exercises.filter((ex) => {
      const mOk = muscleFilter === 'all' || ex.primaryMuscle === muscleFilter;
      const cOk = !onlyToConfirm || Boolean(exerciseMeta.get(ex.id)?.hasConfirm);
      const qOk =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        MUSCLE_LABELS[ex.primaryMuscle].toLowerCase().includes(q) ||
        EQUIPMENT_LABELS[ex.equipment]?.toLowerCase().includes(q);
      return mOk && cOk && qOk;
    });
  }, [state.exercises, query, muscleFilter, onlyToConfirm, exerciseMeta]);

  const selectedEx: Exercise | null = selectedExId ? exMap.get(selectedExId) ?? null : null;

  const selectedHistory = useMemo(() => {
    if (!selectedEx) return [];
    return getExerciseHistory(selectedEx.id, state.sessions);
  }, [selectedEx, state.sessions]);

  const selectedSuggestion = useMemo(() => {
    if (!selectedEx) return null;
    return computeExerciseSuggestion(selectedEx, state.sessions);
  }, [selectedEx, state.sessions]);

  const painEvents = useMemo(() => {
    if (!selectedEx) return [];
    return selectedHistory.flatMap((h) =>
      h.sets
        .filter((s) => s.fatigue === 'pain')
        .map((s) => ({ date: h.session.date, set: s }))
    );
  }, [selectedEx, selectedHistory]);

  const chartPoints = useMemo(() => {
    if (!selectedEx) return [];
    return [...selectedHistory]
      .reverse()
      .map((entry) => {
        const label = formatDateShort(entry.session.date);
        if (chartMetric === 'weight') {
          const maxW = entry.sets.reduce((m, s) => Math.max(m, s.weightKg ?? 0), 0);
          return { label, value: maxW };
        }
        if (chartMetric === '1rm') {
          const max1RM = entry.sets.reduce(
            (m, s) => Math.max(m, estimate1RM(s.weightKg, s.reps)),
            0
          );
          return { label, value: max1RM };
        }
        const totalReps = entry.sets.reduce((sum, s) => sum + (s.reps ?? s.durationSec ?? 0), 0);
        return { label, value: totalReps };
      })
      .filter((p) => p.value > 0);
  }, [selectedEx, selectedHistory, chartMetric]);

  const handleCreateExercise = () => {
    if (!newName.trim()) return;
    store.addExercise({
      name: newName.trim(),
      primaryMuscle: newMuscle,
      secondaryMuscles: [],
      equipment: newEquip,
      measureType: newMeasure,
      replacementIds: [],
      defaultRestSec: 90,
      defaultRepMin: newMeasure === 'time' ? undefined : 8,
      defaultRepMax: newMeasure === 'time' ? undefined : 12,
      defaultTimeSec: newMeasure === 'time' ? 30 : undefined,
    });
    setNewName('');
    setShowNewSheet(false);
  };

  const handleSaveConfirmSet = () => {
    if (!confirmingSet) return;
    const w =
      confirmingSet.weight.trim() === ''
        ? null
        : Number(confirmingSet.weight.replace(',', '.'));
    const v =
      confirmingSet.repsOrTime.trim() === ''
        ? null
        : Number(confirmingSet.repsOrTime.replace(',', '.'));

    store.updateLoggedSet(confirmingSet.sessionId, confirmingSet.setId, {
      weightKg: w !== null && !Number.isNaN(w) ? w : null,
      ...(confirmingSet.isTime
        ? { durationSec: v !== null && !Number.isNaN(v) ? v : null }
        : { reps: v !== null && !Number.isNaN(v) ? v : null }),
      toConfirm: false,
      toConfirmReason: undefined,
    });
    setConfirmingSet(null);
  };

  return (
    <div className="stack-md">
      <div className="screen-header">
        <div>
          <h1 className="screen-title">Ejercicios</h1>
          <p className="screen-subtitle">
            {state.exercises.length} ejercicios · buscador por músculo e historial
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => setShowNewSheet(true)}
        >
          <Plus size={15} /> Nuevo
        </button>
      </div>

      {/* Buscador */}
      <div style={{ position: 'relative' }}>
        <Search
          size={17}
          style={{
            position: 'absolute',
            left: 13,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-muted)',
          }}
        />
        <input
          className="input"
          style={{ paddingLeft: 38 }}
          placeholder="Buscar ejercicio, máquina o músculo..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Filtro por músculo + filtro rápido "A confirmar" */}
      <div className="chip-scroll">
        {confirmExerciseCount > 0 && (
          <button
            type="button"
            className={`chip ${onlyToConfirm ? 'tone-warning' : ''}`}
            onClick={() => setOnlyToConfirm((v) => !v)}
          >
            <AlertCircle size={13} /> A confirmar ({confirmExerciseCount})
          </button>
        )}
        <button
          type="button"
          className={`chip ${muscleFilter === 'all' && !onlyToConfirm ? 'active' : ''}`}
          onClick={() => {
            setMuscleFilter('all');
            setOnlyToConfirm(false);
          }}
        >
          Todos ({state.exercises.length})
        </button>
        {(Object.keys(MUSCLE_LABELS) as MuscleGroup[]).map((m) => (
          <button
            key={m}
            type="button"
            className={`chip ${muscleFilter === m ? 'active' : ''}`}
            onClick={() => setMuscleFilter(m)}
          >
            {MUSCLE_LABELS[m]}
          </button>
        ))}
      </div>

      {/* Lista de ejercicios */}
      <div className="stack-xs">
        {filtered.length === 0 && (
          <div className="glass-card-compact stack-sm" style={{ textAlign: 'center', padding: 20 }}>
            <div className="text-sm text-muted">
              No encontramos ejercicios para ese filtro.
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              style={{ alignSelf: 'center' }}
              onClick={() => {
                setNewName(query.trim());
                setShowNewSheet(true);
              }}
            >
              <Plus size={15} /> Crear “{query.trim() || 'nuevo ejercicio'}”
            </button>
          </div>
        )}

        {filtered.map((ex) => {
          const rec = records[ex.id];
          const meta = exerciseMeta.get(ex.id);
          const sessionsCount = meta?.sessionsCount ?? 0;
          const hasConfirm = meta?.hasConfirm ?? false;
          const hasPain = meta?.hasPain ?? false;

          return (
            <button
              key={ex.id}
              type="button"
              className="glass-card-compact"
              style={{ textAlign: 'left', width: '100%' }}
              onClick={() => setSelectedExId(ex.id)}
            >
              <div className="row-between">
                <div>
                  <div className="font-bold">{ex.name}</div>
                  <div className="text-xs text-muted" style={{ marginTop: 2 }}>
                    {MUSCLE_LABELS[ex.primaryMuscle]} · {EQUIPMENT_LABELS[ex.equipment]}
                  </div>
                </div>
                {rec ? (
                  <div className="solid-metric-pill text-xs">
                    {formatWeight(rec.bestWeightKg)}
                  </div>
                ) : (
                  <span className="text-xs text-muted">Sin registro</span>
                )}
              </div>

              {(rec || sessionsCount > 0 || hasConfirm || hasPain) && (
                <div className="chip-row" style={{ marginTop: 8 }}>
                  {rec && rec.best1RM > 0 && (
                    <span className="badge badge-info">1RM est. {rec.best1RM} kg</span>
                  )}
                  {sessionsCount > 0 && (
                    <span className="badge badge-muted">
                      {sessionsCount} {sessionsCount === 1 ? 'sesión' : 'sesiones'}
                    </span>
                  )}
                  {hasConfirm && (
                    <span className="badge badge-warning">
                      <AlertCircle size={11} /> A confirmar
                    </span>
                  )}
                  {hasPain && (
                    <span className="badge badge-danger">
                      <AlertTriangle size={11} /> Molestia registrada
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* SHEET: DETALLE DE EJERCICIO */}
      <BottomSheet
        open={Boolean(selectedEx)}
        title={selectedEx?.name ?? ''}
        onClose={() => {
          setSelectedExId(null);
          setConfirmingSet(null);
        }}
      >
        {selectedEx && selectedSuggestion && (
          <div className="stack-md">
            <div className="chip-row">
              <span className="badge badge-info">{MUSCLE_LABELS[selectedEx.primaryMuscle]}</span>
              <span className="badge badge-muted">{EQUIPMENT_LABELS[selectedEx.equipment]}</span>
              <span className="badge badge-muted">
                {selectedEx.measureType === 'time'
                  ? 'Por tiempo'
                  : selectedEx.measureType === 'reps_per_side'
                    ? 'Reps por lado'
                    : 'Repeticiones'}
              </span>
            </div>

            {/* Récords en alto contraste */}
            <div className="grid-2">
              <div className="solid-metric-box">
                <span className="font-bold" style={{ fontSize: 22 }}>
                  {records[selectedEx.id]
                    ? formatWeight(records[selectedEx.id].bestWeightKg)
                    : '—'}
                </span>
                <span className="solid-unit">
                  <Award size={11} style={{ verticalAlign: 'middle' }} /> Mejor peso
                </span>
              </div>
              <div className="solid-metric-box">
                <span className="font-bold" style={{ fontSize: 22 }}>
                  {records[selectedEx.id] && records[selectedEx.id].best1RM > 0
                    ? `${records[selectedEx.id].best1RM} kg`
                    : '—'}
                </span>
                <span className="solid-unit">1RM estimado</span>
              </div>
            </div>

            {/* Sugerencia para la próxima vez */}
            <div className="glass-soft" style={{ padding: '12px 13px' }}>
              <div className="row-between">
                <span className="row-center font-bold text-sm">
                  <TrendingUp size={16} color="var(--accent-primary)" /> Próxima vez
                </span>
                <span
                  className={`badge ${
                    selectedSuggestion.action === 'increase' ? 'badge-success' : 'badge-info'
                  }`}
                >
                  {selectedSuggestion.recommendedWeightKg !== null
                    ? formatWeight(selectedSuggestion.recommendedWeightKg)
                    : selectedSuggestion.recommendedReps}
                </span>
              </div>
              <p className="text-xs text-secondary" style={{ margin: '6px 0 0' }}>
                {selectedSuggestion.reason}
              </p>
            </div>

            {/* Alerta separada de molestias/dolor */}
            {painEvents.length > 0 && (
              <div
                className="glass-soft"
                style={{
                  padding: '11px 12px',
                  borderColor: 'var(--danger-border)',
                  background: 'var(--danger-bg)',
                }}
              >
                <div className="row-center font-bold text-sm" style={{ color: 'var(--danger)' }}>
                  <AlertTriangle size={16} /> Molestia o dolor registrado ({painEvents.length})
                </div>
                <div className="stack-xs" style={{ marginTop: 6 }}>
                  {painEvents.map((ev) => (
                    <div key={ev.set.id} className="text-xs">
                      <strong>{formatDateShort(ev.date)}</strong> · {formatWeight(ev.set.weightKg)}
                      {ev.set.note ? ` — ${ev.set.note}` : ''}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Gráfico por ejercicio */}
            {selectedHistory.length > 0 && (
              <div className="stack-xs">
                <div className="row-between">
                  <span className="section-label" style={{ margin: 0 }}>
                    Evolución
                  </span>
                  <div className="row-center">
                    {(['weight', '1rm', 'reps'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`chip ${chartMetric === m ? 'active' : ''}`}
                        style={{ minHeight: 30, padding: '4px 10px', fontSize: 12 }}
                        onClick={() => setChartMetric(m)}
                      >
                        {m === 'weight' ? 'Peso' : m === '1rm' ? '1RM' : 'Reps'}
                      </button>
                    ))}
                  </div>
                </div>
                <MiniChart
                  points={chartPoints}
                  unit={chartMetric === 'reps' ? '' : 'kg'}
                  accentColor={chartMetric === '1rm' ? '#818cf8' : '#38bdf8'}
                />
              </div>
            )}

            {/* Reemplazos equivalentes */}
            {selectedEx.replacementIds.length > 0 && (
              <div>
                <div className="section-label">Si la máquina está ocupada</div>
                <div className="chip-row">
                  {selectedEx.replacementIds.map((rid) => {
                    const alt = exMap.get(rid);
                    if (!alt) return null;
                    return (
                      <button
                        key={rid}
                        type="button"
                        className="chip"
                        onClick={() => setSelectedExId(rid)}
                      >
                        {alt.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Historial completo */}
            <div className="stack-xs">
              <div className="section-label">Historial ({selectedHistory.length} sesiones)</div>
              {selectedHistory.length === 0 && (
                <p className="text-xs text-muted">Aún no registraste series de este ejercicio.</p>
              )}

              {selectedHistory.map(({ session, sets }) => (
                <div key={session.id} className="glass-soft stack-xs" style={{ padding: '11px 12px' }}>
                  <div className="row-between">
                    <span className="font-bold text-sm">{formatDateShort(session.date)}</span>
                    <span className="text-xs text-muted">{session.routineDayName}</span>
                  </div>
                  {sets.map((s) => {
                    const rirLabel = RIR_OPTIONS.find((r) => r.value === s.rir)?.shortLabel;
                    const isEditingThis = confirmingSet?.setId === s.id;
                    const isTime = selectedEx.measureType === 'time';
                    return (
                      <div key={s.id} className="stack-xs">
                        <div className="row-between text-xs">
                          <span className="tabular">
                            <strong>S{s.setNumber}:</strong>{' '}
                            {isTime
                              ? `${s.durationSec ?? '?'} s`
                              : `${formatWeight(s.weightKg)} × ${s.reps ?? '?'}`}
                            {rirLabel ? ` · ${rirLabel}` : ''}
                          </span>
                          <div className="row-center">
                            {s.fatigue === 'pain' && (
                              <span className="badge badge-danger">Dolor</span>
                            )}
                            {s.toConfirm && (
                              <button
                                type="button"
                                className="badge badge-warning"
                                onClick={() =>
                                  setConfirmingSet({
                                    sessionId: session.id,
                                    setId: s.id,
                                    weight: s.weightKg !== null ? String(s.weightKg) : '',
                                    repsOrTime: isTime
                                      ? s.durationSec !== null
                                        ? String(s.durationSec)
                                        : ''
                                      : s.reps !== null
                                        ? String(s.reps)
                                        : '',
                                    isTime,
                                  })
                                }
                              >
                                Confirmar
                              </button>
                            )}
                          </div>
                        </div>
                        {s.note && <div className="text-xs text-muted">“{s.note}”</div>}
                        {s.toConfirm && s.toConfirmReason && !isEditingThis && (
                          <div className="text-xs" style={{ color: 'var(--warning)' }}>
                            Pendiente: {s.toConfirmReason}
                          </div>
                        )}
                        {isEditingThis && confirmingSet && (
                          <div className="grid-3" style={{ marginTop: 4 }}>
                            <input
                              inputMode="decimal"
                              className="input"
                              placeholder="Peso kg"
                              value={confirmingSet.weight}
                              onChange={(e) =>
                                setConfirmingSet({ ...confirmingSet, weight: e.target.value })
                              }
                            />
                            <input
                              inputMode="decimal"
                              className="input"
                              placeholder={confirmingSet.isTime ? 'Segundos' : 'Reps'}
                              value={confirmingSet.repsOrTime}
                              onChange={(e) =>
                                setConfirmingSet({ ...confirmingSet, repsOrTime: e.target.value })
                              }
                            />
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={handleSaveConfirmSet}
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

      {/* SHEET: NUEVO EJERCICIO */}
      <BottomSheet
        open={showNewSheet}
        title="Nuevo ejercicio"
        onClose={() => setShowNewSheet(false)}
      >
        <div className="stack-sm">
          <div className="stack-xs">
            <label className="section-label">Nombre</label>
            <input
              className="input"
              placeholder="Ej. Remo en polea baja"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>

          <div className="stack-xs">
            <label className="section-label">Músculo principal</label>
            <select
              className="select"
              value={newMuscle}
              onChange={(e) => setNewMuscle(e.target.value as MuscleGroup)}
            >
              {(Object.keys(MUSCLE_LABELS) as MuscleGroup[]).map((m) => (
                <option key={m} value={m}>
                  {MUSCLE_LABELS[m]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid-2">
            <div className="stack-xs">
              <label className="section-label">Equipo</label>
              <select
                className="select"
                value={newEquip}
                onChange={(e) => setNewEquip(e.target.value as EquipmentType)}
              >
                {Object.entries(EQUIPMENT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="stack-xs">
              <label className="section-label">Medida</label>
              <select
                className="select"
                value={newMeasure}
                onChange={(e) => setNewMeasure(e.target.value as MeasureType)}
              >
                <option value="reps">Repeticiones</option>
                <option value="reps_per_side">Reps por lado</option>
                <option value="time">Tiempo (seg)</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            disabled={!newName.trim()}
            onClick={handleCreateExercise}
          >
            Guardar en catálogo
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
