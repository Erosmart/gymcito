import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import type { GymStore } from '../store/useGymStore';
import type { MuscleGroup, SplitGroup } from '../types/gym';
import {
  MUSCLE_LABELS,
  computeExerciseSuggestion,
  formatWeight,
  getRoutinePlannedSetsByMuscle,
  uid,
} from '../utils/calculations';

interface RutinaScreenProps {
  store: GymStore;
  onStartDay: (dayId: string) => void;
}

const REP_RANGE_PRESETS: { min: number; max: number; label: string }[] = [
  { min: 6, max: 10, label: '6–10' },
  { min: 8, max: 12, label: '8–12' },
  { min: 10, max: 12, label: '10–12' },
  { min: 12, max: 15, label: '12–15' },
  { min: 15, max: 20, label: '15–20' },
];

const TIME_PRESETS = [20, 30, 45, 60];

export function RutinaScreen({ store, onStartDay }: RutinaScreenProps) {
  const { state, activeRoutine } = store;
  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises]
  );

  const [selectedDayId, setSelectedDayId] = useState<string>(
    activeRoutine?.days[0]?.id ?? ''
  );
  const [editing, setEditing] = useState(false);
  const [showAddExSheet, setShowAddExSheet] = useState(false);
  const [showNewRoutineSheet, setShowNewRoutineSheet] = useState(false);
  const [showAddDaySheet, setShowAddDaySheet] = useState(false);
  const [exSearch, setExSearch] = useState('');
  const [exMuscleFilter, setExMuscleFilter] = useState<MuscleGroup | 'all'>('all');

  // New routine form
  const [newRoutineName, setNewRoutineName] = useState('');
  const [newRoutineDesc, setNewRoutineDesc] = useState('');

  // New day form
  const [newDayName, setNewDayName] = useState('');
  const [newDaySplit, setNewDaySplit] = useState<SplitGroup>('upper');

  const currentDay =
    activeRoutine?.days.find((d) => d.id === selectedDayId) ?? activeRoutine?.days[0];

  const weeklyPlanned = useMemo(
    () => (activeRoutine ? getRoutinePlannedSetsByMuscle(activeRoutine, state.exercises) : []),
    [activeRoutine, state.exercises]
  );

  const catalogFiltered = useMemo(() => {
    const q = exSearch.trim().toLowerCase();
    return state.exercises.filter((e) => {
      const matchM = exMuscleFilter === 'all' || e.primaryMuscle === exMuscleFilter;
      const matchQ =
        !q ||
        e.name.toLowerCase().includes(q) ||
        MUSCLE_LABELS[e.primaryMuscle].toLowerCase().includes(q);
      return matchM && matchQ;
    });
  }, [state.exercises, exSearch, exMuscleFilter]);

  const handleSelectRoutine = (id: string) => {
    store.setActiveRoutine(id);
    const rut = state.routines.find((r) => r.id === id);
    if (rut?.days[0]) setSelectedDayId(rut.days[0].id);
    setEditing(false);
  };

  const handleCreateRoutine = () => {
    if (!newRoutineName.trim()) return;
    const d1 = uid('day');
    store.addRoutine({
      name: newRoutineName.trim(),
      description: newRoutineDesc.trim() || 'Rutina personalizada',
      startDate: new Date().toISOString().slice(0, 10),
      days: [
        { id: d1, name: 'Día 1 · Superior', splitGroup: 'upper' as SplitGroup, order: 1, exercises: [] },
        { id: uid('day'), name: 'Día 2 · Inferior', splitGroup: 'lower' as SplitGroup, order: 2, exercises: [] },
      ],
    });
    setSelectedDayId(d1);
    setNewRoutineName('');
    setNewRoutineDesc('');
    setShowNewRoutineSheet(false);
    setEditing(true);
  };

  const handleAddDay = () => {
    if (!activeRoutine || !newDayName.trim()) return;
    const id = store.addDayToRoutine(activeRoutine.id, newDayName.trim(), newDaySplit);
    setSelectedDayId(id);
    setNewDayName('');
    setShowAddDaySheet(false);
  };

  if (!activeRoutine || !currentDay) {
    return null;
  }

  return (
    <div className="stack-md">
      <div className="screen-header">
        <div>
          <h1 className="screen-title">Rutina</h1>
          <p className="screen-subtitle">Días, ejercicios y volumen semanal editable</p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-glass"
          onClick={() => setShowNewRoutineSheet(true)}
        >
          <Plus size={15} /> Nueva
        </button>
      </div>

      {/* Selector de rutina */}
      <div className="chip-scroll">
        {state.routines.map((r) => (
          <button
            key={r.id}
            type="button"
            className={`chip ${r.id === activeRoutine.id ? 'active' : ''}`}
            onClick={() => handleSelectRoutine(r.id)}
          >
            {r.name}
          </button>
        ))}
      </div>

      {/* Info de rutina + diagnóstico rápido de volumen */}
      <div className="glass-card-compact stack-sm">
        <div className="row-between">
          <div>
            <div className="font-bold">{activeRoutine.name}</div>
            <div className="text-xs text-muted">{activeRoutine.description}</div>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${editing ? 'btn-primary' : 'btn-glass'}`}
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? <Check size={15} /> : <Edit3 size={15} />}
            {editing ? 'Listo' : 'Editar'}
          </button>
        </div>

        <div>
          <div className="section-label">Volumen semanal planificado (series por músculo)</div>
          <div className="chip-row">
            {weeklyPlanned.map((item) => {
              const tone =
                item.sets >= 20
                  ? 'badge-warning'
                  : item.sets < 6
                    ? 'badge-muted'
                    : 'badge-success';
              return (
                <span key={item.muscle} className={`badge ${tone}`}>
                  {MUSCLE_LABELS[item.muscle]}: {item.sets}
                </span>
              );
            })}
            {weeklyPlanned.length === 0 && (
              <span className="text-xs text-muted">Agregá ejercicios para ver el volumen semanal.</span>
            )}
          </div>
        </div>
      </div>

      {/* Selector de días */}
      <div className="chip-scroll">
        {activeRoutine.days.map((day) => (
          <button
            key={day.id}
            type="button"
            className={`chip ${day.id === currentDay.id ? 'active' : ''}`}
            onClick={() => setSelectedDayId(day.id)}
          >
            {day.name} ({day.exercises.length})
          </button>
        ))}
        {editing && (
          <button
            type="button"
            className="chip"
            onClick={() => setShowAddDaySheet(true)}
          >
            <Plus size={14} /> Día
          </button>
        )}
      </div>

      {/* Lista de ejercicios del día */}
      <div className="glass-card stack-sm">
        {!editing ? (
          <div className="row-between">
            <div>
              <div className="font-bold" style={{ fontSize: 17 }}>
                {currentDay.name}
              </div>
              <div className="text-xs text-muted">
                {currentDay.exercises.reduce((a, e) => a + e.sets, 0)} series planificadas ·{' '}
                {currentDay.splitGroup === 'upper'
                  ? 'Tren superior'
                  : currentDay.splitGroup === 'lower'
                    ? 'Tren inferior'
                    : 'Mixto'}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => onStartDay(currentDay.id)}
            >
              <Play size={14} fill="currentColor" /> Entrenar
            </button>
          </div>
        ) : (
          <div className="stack-xs">
            <div className="row-between" style={{ gap: 8 }}>
              <input
                className="input"
                value={currentDay.name}
                onChange={(e) =>
                  store.renameRoutineDay(
                    activeRoutine.id,
                    currentDay.id,
                    e.target.value,
                    currentDay.splitGroup
                  )
                }
                aria-label="Nombre del día"
              />
              {activeRoutine.days.length > 1 && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    const remaining = activeRoutine.days.filter((d) => d.id !== currentDay.id);
                    store.removeDayFromRoutine(activeRoutine.id, currentDay.id);
                    if (remaining[0]) setSelectedDayId(remaining[0].id);
                  }}
                  title="Eliminar día"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
            <div className="chip-row">
              {(['upper', 'lower', 'full'] as SplitGroup[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className={`chip ${currentDay.splitGroup === sp ? 'active' : ''}`}
                  style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }}
                  onClick={() =>
                    store.renameRoutineDay(activeRoutine.id, currentDay.id, currentDay.name, sp)
                  }
                >
                  {sp === 'upper' ? 'Tren superior' : sp === 'lower' ? 'Tren inferior' : 'Mixto'}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="stack-xs">
          {currentDay.exercises.length === 0 && (
            <div className="glass-soft" style={{ padding: 16, textAlign: 'center' }}>
              <span className="text-sm text-muted">Este día todavía no tiene ejercicios.</span>
            </div>
          )}

          {currentDay.exercises.map((planned, idx) => {
            const ex = exMap.get(planned.exerciseId);
            if (!ex) return null;
            const sug = computeExerciseSuggestion(ex, state.sessions);

            return (
              <div
                key={planned.id}
                className="glass-soft stack-xs"
                style={{ padding: '11px 12px' }}
              >
                <div className="row-between">
                  <div>
                    <div className="font-bold text-sm">
                      {idx + 1}. {ex.name}
                    </div>
                    <div className="text-xs text-muted">
                      {MUSCLE_LABELS[ex.primaryMuscle]}
                      {planned.notes ? ` · ${planned.notes}` : ''}
                    </div>
                  </div>
                  <span className="solid-metric-pill text-xs">
                    {planned.sets}×
                    {planned.targetTimeSec
                      ? `${planned.targetTimeSec}s`
                      : planned.repMin === planned.repMax
                        ? `${planned.repMin}`
                        : `${planned.repMin ?? 8}–${planned.repMax ?? 12}`}
                  </span>
                </div>

                {!editing ? (
                  <div className="row-between text-xs text-muted">
                    <span>Descanso: {planned.restSec} s</span>
                    <span>
                      Próxima:{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {sug.recommendedWeightKg !== null
                          ? formatWeight(sug.recommendedWeightKg)
                          : 'A definir'}
                      </strong>
                    </span>
                  </div>
                ) : (
                  <div className="stack-xs" style={{ marginTop: 4 }}>
                    <div className="row-between">
                      <div className="row-center">
                        <span className="text-xs text-muted">Series:</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-solid"
                          style={{ minWidth: 34, padding: '4px 8px' }}
                          onClick={() =>
                            store.updatePlannedExercise(
                              activeRoutine.id,
                              currentDay.id,
                              planned.id,
                              { sets: Math.max(1, planned.sets - 1) }
                            )
                          }
                        >
                          −
                        </button>
                        <span className="font-bold tabular">{planned.sets}</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-solid"
                          style={{ minWidth: 34, padding: '4px 8px' }}
                          onClick={() =>
                            store.updatePlannedExercise(
                              activeRoutine.id,
                              currentDay.id,
                              planned.id,
                              { sets: Math.min(8, planned.sets + 1) }
                            )
                          }
                        >
                          +
                        </button>
                      </div>

                      <div className="row-center">
                        <span className="text-xs text-muted">Desc:</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-glass"
                          onClick={() =>
                            store.updatePlannedExercise(
                              activeRoutine.id,
                              currentDay.id,
                              planned.id,
                              { restSec: planned.restSec >= 150 ? 60 : planned.restSec + 15 }
                            )
                          }
                        >
                          {planned.restSec}s
                        </button>
                      </div>
                    </div>

                    {/* Rango de reps o tiempo editable */}
                    <div className="chip-scroll">
                      {ex.measureType === 'time'
                        ? TIME_PRESETS.map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              className={`chip ${planned.targetTimeSec === sec ? 'active' : ''}`}
                              style={{ minHeight: 30, padding: '3px 10px', fontSize: 12 }}
                              onClick={() =>
                                store.updatePlannedExercise(
                                  activeRoutine.id,
                                  currentDay.id,
                                  planned.id,
                                  { targetTimeSec: sec }
                                )
                              }
                            >
                              {sec}s
                            </button>
                          ))
                        : REP_RANGE_PRESETS.map((rng) => {
                            const active =
                              planned.repMin === rng.min && planned.repMax === rng.max;
                            return (
                              <button
                                key={rng.label}
                                type="button"
                                className={`chip ${active ? 'active' : ''}`}
                                style={{ minHeight: 30, padding: '3px 10px', fontSize: 12 }}
                                onClick={() =>
                                  store.updatePlannedExercise(
                                    activeRoutine.id,
                                    currentDay.id,
                                    planned.id,
                                    { repMin: rng.min, repMax: rng.max }
                                  )
                                }
                              >
                                {rng.label} reps
                              </button>
                            );
                          })}
                    </div>

                    <div className="row-between">
                      <div className="row-center">
                        <button
                          type="button"
                          className="btn btn-sm btn-glass"
                          disabled={idx === 0}
                          onClick={() =>
                            store.moveExerciseInDay(activeRoutine.id, currentDay.id, planned.id, -1)
                          }
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-glass"
                          disabled={idx === currentDay.exercises.length - 1}
                          onClick={() =>
                            store.moveExerciseInDay(activeRoutine.id, currentDay.id, planned.id, 1)
                          }
                        >
                          <ArrowDown size={14} />
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() =>
                          store.removeExerciseFromDay(activeRoutine.id, currentDay.id, planned.id)
                        }
                      >
                        <Trash2 size={14} /> Quitar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {editing && (
          <button
            type="button"
            className="btn btn-glass btn-full"
            onClick={() => setShowAddExSheet(true)}
          >
            <Plus size={17} /> Agregar ejercicio a {currentDay.name}
          </button>
        )}
      </div>

      {/* SHEET: AGREGAR EJERCICIO AL DÍA */}
      <BottomSheet
        open={showAddExSheet}
        title={`Agregar a ${currentDay.name}`}
        onClose={() => setShowAddExSheet(false)}
      >
        <div className="stack-sm">
          <div style={{ position: 'relative' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 36 }}
              placeholder="Buscar ejercicio..."
              value={exSearch}
              onChange={(e) => setExSearch(e.target.value)}
            />
          </div>

          <div className="chip-scroll">
            <button
              type="button"
              className={`chip ${exMuscleFilter === 'all' ? 'active' : ''}`}
              onClick={() => setExMuscleFilter('all')}
            >
              Todos
            </button>
            {(Object.keys(MUSCLE_LABELS) as MuscleGroup[]).map((m) => (
              <button
                key={m}
                type="button"
                className={`chip ${exMuscleFilter === m ? 'active' : ''}`}
                onClick={() => setExMuscleFilter(m)}
              >
                {MUSCLE_LABELS[m]}
              </button>
            ))}
          </div>

          <div className="stack-xs" style={{ maxHeight: 340, overflowY: 'auto' }}>
            {catalogFiltered.map((ex) => (
              <button
                key={ex.id}
                type="button"
                className="glass-soft row-between"
                style={{ padding: '11px 12px', textAlign: 'left' }}
                onClick={() => {
                  store.addExerciseToDay(activeRoutine.id, currentDay.id, {
                    exerciseId: ex.id,
                    sets: 3,
                    repMin: ex.defaultRepMin ?? 8,
                    repMax: ex.defaultRepMax ?? 12,
                    targetTimeSec: ex.defaultTimeSec,
                    restSec: ex.defaultRestSec ?? 90,
                  });
                  setShowAddExSheet(false);
                }}
              >
                <div>
                  <div className="font-bold text-sm">{ex.name}</div>
                  <div className="text-xs text-muted">{MUSCLE_LABELS[ex.primaryMuscle]}</div>
                </div>
                <Plus size={17} color="var(--accent-primary)" />
              </button>
            ))}
            {catalogFiltered.length === 0 && (
              <p className="text-xs text-muted" style={{ textAlign: 'center', padding: 12 }}>
                No se encontraron ejercicios con ese filtro.
              </p>
            )}
          </div>
        </div>
      </BottomSheet>

      {/* SHEET: AGREGAR DÍA */}
      <BottomSheet
        open={showAddDaySheet}
        title="Agregar día a la rutina"
        onClose={() => setShowAddDaySheet(false)}
      >
        <div className="stack-sm">
          <div className="stack-xs">
            <label className="section-label">Nombre del día</label>
            <input
              className="input"
              placeholder="Ej. Superior C o Brazos"
              value={newDayName}
              onChange={(e) => setNewDayName(e.target.value)}
            />
          </div>
          <div className="stack-xs">
            <label className="section-label">Enfoque</label>
            <div className="chip-row">
              {(['upper', 'lower', 'full'] as SplitGroup[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className={`chip ${newDaySplit === sp ? 'active' : ''}`}
                  onClick={() => setNewDaySplit(sp)}
                >
                  {sp === 'upper' ? 'Tren superior' : sp === 'lower' ? 'Tren inferior' : 'Mixto'}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            disabled={!newDayName.trim()}
            onClick={handleAddDay}
          >
            Agregar día
          </button>
        </div>
      </BottomSheet>

      {/* SHEET: NUEVA RUTINA */}
      <BottomSheet
        open={showNewRoutineSheet}
        title="Nueva rutina"
        onClose={() => setShowNewRoutineSheet(false)}
      >
        <div className="stack-sm">
          <div className="stack-xs">
            <label className="section-label">Nombre</label>
            <input
              className="input"
              placeholder="Ej. Mesociclo enero 2027"
              value={newRoutineName}
              onChange={(e) => setNewRoutineName(e.target.value)}
            />
          </div>
          <div className="stack-xs">
            <label className="section-label">Descripción</label>
            <input
              className="input"
              placeholder="Ej. 4 días Upper / Lower"
              value={newRoutineDesc}
              onChange={(e) => setNewRoutineDesc(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            disabled={!newRoutineName.trim()}
            onClick={handleCreateRoutine}
          >
            Crear rutina
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
