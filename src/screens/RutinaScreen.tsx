import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Play,
  PlayCircle,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { TechniqueSheet, hasTechnique, techniqueLabel } from '../components/TechniquePanel';
import { englishName, searchExercises } from '../data/exerciseSearch';
import { APP_COPY, detectLanguage } from '../i18n/appCopy';
import type { GymStore } from '../store/useGymStore';
import type { AppLanguage, Exercise, MuscleGroup, SplitGroup } from '../types/gym';
import {
  computeExerciseSuggestion,
  formatWeight,
  getTodayISO,
  getRoutinePlannedSetsByMuscle,
  uid,
} from '../utils/calculations';

interface RutinaScreenProps {
  store: GymStore;
  onStartDay: (dayId: string) => void;
  language?: AppLanguage;
}

const REP_RANGE_PRESETS: { min: number; max: number; label: string }[] = [
  { min: 6, max: 10, label: '6–10' },
  { min: 8, max: 12, label: '8–12' },
  { min: 10, max: 12, label: '10–12' },
  { min: 12, max: 15, label: '12–15' },
  { min: 15, max: 20, label: '15–20' },
];

const TIME_PRESETS = [20, 30, 45, 60];

export function RutinaScreen({ store, onStartDay, language }: RutinaScreenProps) {
  const { state, activeRoutine, activeSession } = store;
  const lang = language ?? detectLanguage(state.profile.language);
  const t = APP_COPY[lang];
  const ru = t.rutina;
  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises]
  );

  const [selectedDayId, setSelectedDayId] = useState<string>(
    activeRoutine?.days[0]?.id ?? ''
  );
  const [editing, setEditing] = useState(false);
  const [techniqueEx, setTechniqueEx] = useState<Exercise | null>(null);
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
    return searchExercises(state.exercises, exSearch).filter(
      (e) => exMuscleFilter === 'all' || e.primaryMuscle === exMuscleFilter
    );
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
      description: newRoutineDesc.trim() || ru.customRoutine,
      startDate: getTodayISO(),
      days: [
        { id: d1, name: ru.defaultDay1, splitGroup: 'upper' as SplitGroup, order: 1, exercises: [] },
        { id: uid('day'), name: ru.defaultDay2, splitGroup: 'lower' as SplitGroup, order: 2, exercises: [] },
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

  /** Un día no puede quedar sin nombre: vuelve a "Día 1", "Día 2"… */
  const ensureDayName = () => {
    if (currentDay.name.trim()) return;
    const number = activeRoutine.days.findIndex((d) => d.id === currentDay.id) + 1;
    store.renameRoutineDay(
      activeRoutine.id,
      currentDay.id,
      `${ru.dayChip} ${number}`,
      currentDay.splitGroup
    );
  };

  return (
    <div className="stack-md">
      <div className="screen-header">
        <div>
          <h1 className="screen-title">{ru.title}</h1>
          <p className="screen-subtitle">{ru.subtitle}</p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-glass"
          onClick={() => setShowNewRoutineSheet(true)}
        >
          <Plus size={15} /> {ru.newButton}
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

      <div className="desk-cols wide-right">
      <div className="desk-col">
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
            onClick={() => {
              ensureDayName();
              setEditing((v) => !v);
            }}
          >
            {editing ? <Check size={15} /> : <Edit3 size={15} />}
            {editing ? ru.done : ru.edit}
          </button>
        </div>

        <div>
          <div className="section-label">{ru.plannedVolume}</div>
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
                  {t.muscles[item.muscle]}: {item.sets}
                </span>
              );
            })}
            {weeklyPlanned.length === 0 && (
              <span className="text-xs text-muted">{ru.addForVolume}</span>
            )}
          </div>
        </div>
      </div>

      </div>
      <div className="desk-col">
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
            <Plus size={14} /> {ru.dayChip}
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
                {ru.plannedSets(currentDay.exercises.reduce((a, e) => a + e.sets, 0))} ·{' '}
                {t.split[currentDay.splitGroup]}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => onStartDay(currentDay.id)}
            >
              <Play size={14} fill="currentColor" /> {activeSession ? ru.goToSession : ru.train}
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
                onBlur={ensureDayName}
                aria-label={ru.dayNameAria}
              />
              {activeRoutine.days.length > 1 && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    if (!window.confirm(ru.deleteDayConfirm(currentDay.name))) return;
                    const remaining = activeRoutine.days.filter((d) => d.id !== currentDay.id);
                    store.removeDayFromRoutine(activeRoutine.id, currentDay.id);
                    if (remaining[0]) setSelectedDayId(remaining[0].id);
                  }}
                  title={ru.deleteDay}
                  aria-label={ru.deleteDay}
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
                  style={{ minHeight: 44, padding: '4px 12px', fontSize: 12 }}
                  onClick={() =>
                    store.renameRoutineDay(activeRoutine.id, currentDay.id, currentDay.name, sp)
                  }
                >
                  {t.split[sp]}
                </button>
              ))}
            </div>
          </div>
        )}

        {!editing && activeSession && (
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            {ru.openSession(activeSession.routineDayName)}
          </p>
        )}

        <div className="stack-xs">
          {currentDay.exercises.length === 0 && (
            <div className="glass-soft" style={{ padding: 16, textAlign: 'center' }}>
              <span className="text-sm text-muted">{ru.emptyDay}</span>
            </div>
          )}

          {currentDay.exercises.map((planned, idx) => {
            const ex = exMap.get(planned.exerciseId);
            if (!ex) return null;
            const sug = computeExerciseSuggestion(ex, state.sessions, undefined, lang);
            const english = englishName(ex, lang);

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
                      {english ? `${english} · ` : ''}
                      {t.muscles[ex.primaryMuscle]}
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

                {!editing && hasTechnique(ex.id) && (
                  <button type="button" className="technique-link" style={{ alignSelf: 'flex-start' }} onClick={() => setTechniqueEx(ex)}>
                    <PlayCircle size={16} aria-hidden="true" /> {techniqueLabel(lang)}
                  </button>
                )}

                {!editing ? (
                  <div className="row-between text-xs text-muted">
                    <span>{ru.rest(planned.restSec)}</span>
                    <span>
                      {ru.next}{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {sug.recommendedWeightKg !== null
                          ? formatWeight(sug.recommendedWeightKg, lang)
                          : ru.toBeDefined}
                      </strong>
                    </span>
                  </div>
                ) : (
                  <div className="stack-xs" style={{ marginTop: 4 }}>
                    <div className="row-between" style={{ flexWrap: 'wrap' }}>
                      <div className="row-center">
                        <span className="text-xs text-muted">{ru.setsLabel}</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-solid"
                          style={{ minWidth: 44, minHeight: 44, padding: '4px 8px' }}
                          aria-label={ru.fewerSets(ex.name)}
                          disabled={planned.sets <= 1}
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
                          style={{ minWidth: 44, minHeight: 44, padding: '4px 8px' }}
                          aria-label={ru.moreSets(ex.name)}
                          disabled={planned.sets >= 8}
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
                        <span className="text-xs text-muted">{ru.restShort}</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-glass"
                          style={{ minHeight: 44 }}
                          aria-label={ru.changeRest(ex.name, planned.restSec)}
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
                              style={{ minHeight: 44, padding: '3px 12px', fontSize: 12 }}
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
                                style={{ minHeight: 44, padding: '3px 12px', fontSize: 12 }}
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
                          style={{ minHeight: 44 }}
                          disabled={idx === 0}
                          aria-label={ru.moveUp}
                          onClick={() =>
                            store.moveExerciseInDay(activeRoutine.id, currentDay.id, planned.id, -1)
                          }
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-glass"
                          style={{ minHeight: 44 }}
                          disabled={idx === currentDay.exercises.length - 1}
                          aria-label={ru.moveDown}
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
                        style={{ minHeight: 44 }}
                        onClick={() =>
                          store.removeExerciseFromDay(activeRoutine.id, currentDay.id, planned.id)
                        }
                      >
                        <Trash2 size={14} /> {ru.remove}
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
            <Plus size={17} /> {ru.addExerciseTo(currentDay.name)}
          </button>
        )}
      </div>

      </div>
      </div>

      {/* SHEET: AGREGAR EJERCICIO AL DÍA */}
      <BottomSheet
        closeLabel={t.common.close}
        open={showAddExSheet}
        title={ru.addTo(currentDay.name)}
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
              placeholder={ru.searchExercise}
              aria-label={ru.searchExercise}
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
              {ru.all}
            </button>
            {(Object.keys(t.muscles) as MuscleGroup[]).map((m) => (
              <button
                key={m}
                type="button"
                className={`chip ${exMuscleFilter === m ? 'active' : ''}`}
                onClick={() => setExMuscleFilter(m)}
              >
                {t.muscles[m]}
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
                  setExSearch('');
                  setShowAddExSheet(false);
                }}
              >
                <div>
                  <div className="font-bold text-sm">{ex.name}</div>
                  <div className="text-xs text-muted">
                    {[
                      englishName(ex, lang),
                      t.muscles[ex.primaryMuscle],
                      currentDay.exercises.some((p) => p.exerciseId === ex.id) ? ru.inThisDay : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <Plus size={17} color="var(--accent-primary)" />
              </button>
            ))}
            {catalogFiltered.length === 0 && (
              <p className="text-xs text-muted" style={{ textAlign: 'center', padding: 12 }}>
                {ru.noResults}
              </p>
            )}
          </div>
        </div>
      </BottomSheet>

      {/* SHEET: AGREGAR DÍA */}
      <BottomSheet
        closeLabel={t.common.close}
        open={showAddDaySheet}
        title={ru.addDayTitle}
        onClose={() => setShowAddDaySheet(false)}
      >
        <div className="stack-sm">
          <div className="stack-xs">
            <label className="section-label" htmlFor="new-day-name">
              {ru.dayName}
            </label>
            <input
              id="new-day-name"
              className="input"
              placeholder={ru.dayNamePlaceholder}
              value={newDayName}
              onChange={(e) => setNewDayName(e.target.value)}
            />
          </div>
          <div className="stack-xs">
            <span className="section-label">{ru.focus}</span>
            <div className="chip-row">
              {(['upper', 'lower', 'full'] as SplitGroup[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className={`chip ${newDaySplit === sp ? 'active' : ''}`}
                  onClick={() => setNewDaySplit(sp)}
                >
                  {t.split[sp]}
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
            {ru.addDay}
          </button>
        </div>
      </BottomSheet>

      {/* SHEET: NUEVA RUTINA */}
      <BottomSheet
        closeLabel={t.common.close}
        open={showNewRoutineSheet}
        title={ru.newRoutineTitle}
        onClose={() => setShowNewRoutineSheet(false)}
      >
        <div className="stack-sm">
          <div className="stack-xs">
            <label className="section-label" htmlFor="new-routine-name">
              {t.common.name}
            </label>
            <input
              id="new-routine-name"
              className="input"
              placeholder={ru.routinePlaceholder}
              value={newRoutineName}
              onChange={(e) => setNewRoutineName(e.target.value)}
            />
          </div>
          <div className="stack-xs">
            <label className="section-label" htmlFor="new-routine-description">
              {ru.description}
            </label>
            <input
              id="new-routine-description"
              className="input"
              placeholder={ru.descriptionPlaceholder}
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
            {ru.createRoutine}
          </button>
        </div>
      </BottomSheet>
      <TechniqueSheet exercise={techniqueEx} language={lang} onClose={() => setTechniqueEx(null)} />
    </div>
  );
}
