import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Check,
  PlayCircle,
  Plus,
  Search,
  TrendingUp,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { MiniChart } from '../components/MiniChart';
import { TechniquePanel, hasTechnique, techniqueLabel } from '../components/TechniquePanel';
import { englishName, findSameName, searchExercises } from '../data/exerciseSearch';
import { APP_COPY, detectLanguage } from '../i18n/appCopy';
import type { GymStore } from '../store/useGymStore';
import type {
  AppLanguage,
  EquipmentType,
  Exercise,
  MeasureType,
  MuscleGroup,
} from '../types/gym';
import {
  computeExerciseRecords,
  computeExerciseSuggestion,
  estimate1RM,
  formatDateShort,
  formatNumber,
  formatWeight,
  getExerciseHistory,
  getExerciseRatingInSession,
} from '../utils/calculations';

interface EjerciciosScreenProps {
  store: GymStore;
  language?: AppLanguage;
}

export function EjerciciosScreen({ store, language }: EjerciciosScreenProps) {
  const { state } = store;
  const lang = language ?? detectLanguage(state.profile.language);
  const t = APP_COPY[lang];
  const ej = t.ejercicios;
  const fw = (w: number | null) => formatWeight(w, lang);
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
    const meta = new Map<
      string,
      { sessionsCount: number; hasConfirm: boolean; hasPain: boolean; best: string | null }
    >();
    for (const ex of state.exercises) {
      const hist = getExerciseHistory(ex.id, state.sessions);
      // Sin peso (dominadas, planchas) la mejor marca son las repeticiones o los segundos.
      const isTime = ex.measureType === 'time';
      const best = hist.reduce(
        (max, h) => h.sets.reduce((m, s) => Math.max(m, (isTime ? s.durationSec : s.reps) ?? 0), max),
        0
      );
      meta.set(ex.id, {
        sessionsCount: hist.length,
        hasConfirm: hist.some((h) => h.sets.some((s) => s.toConfirm)),
        hasPain: hist.some((h) => h.sets.some((s) => s.fatigue === 'pain')),
        best: best > 0 ? (isTime ? `${best} s` : `${best} reps`) : null,
      });
    }
    return meta;
  }, [state.exercises, state.sessions]);

  const confirmExerciseCount = useMemo(
    () => Array.from(exerciseMeta.values()).filter((m) => m.hasConfirm).length,
    [exerciseMeta]
  );

  // Al confirmar la última serie el filtro desaparece: la lista vuelve a mostrarse entera.
  const confirmOnly = onlyToConfirm && confirmExerciseCount > 0;

  const filtered = useMemo(
    () =>
      searchExercises(state.exercises, query).filter(
        (ex) =>
          (muscleFilter === 'all' || ex.primaryMuscle === muscleFilter) &&
          (!confirmOnly || Boolean(exerciseMeta.get(ex.id)?.hasConfirm))
      ),
    [state.exercises, query, muscleFilter, confirmOnly, exerciseMeta]
  );

  const selectedEx: Exercise | null = selectedExId ? exMap.get(selectedExId) ?? null : null;

  const selectedHistory = useMemo(() => {
    if (!selectedEx) return [];
    return getExerciseHistory(selectedEx.id, state.sessions);
  }, [selectedEx, state.sessions]);

  const selectedSuggestion = useMemo(() => {
    if (!selectedEx) return null;
    return computeExerciseSuggestion(selectedEx, state.sessions, undefined, lang);
  }, [selectedEx, state.sessions, lang]);

  /** Promedio de esfuerzo (1–10) de las sesiones en que se calificó este ejercicio. */
  const selectedAvgEffort = useMemo(() => {
    if (!selectedEx) return null;
    const efforts = selectedHistory
      .map((h) => getExerciseRatingInSession(h.session, selectedEx.id)?.effort)
      .filter((e): e is number => typeof e === 'number');
    if (efforts.length === 0) return null;
    return Math.round((efforts.reduce((a, e) => a + e, 0) / efforts.length) * 10) / 10;
  }, [selectedEx, selectedHistory]);

  const painEvents = useMemo(() => {
    if (!selectedEx) return [];
    return selectedHistory.flatMap((h) =>
      h.sets
        .filter((s) => s.fatigue === 'pain')
        .map((s) => ({ date: h.session.date, set: s }))
    );
  }, [selectedEx, selectedHistory]);

  // Solo las medidas que este ejercicio tiene: sin peso cargado, van las repeticiones o el tiempo.
  const isTimed = selectedEx?.measureType === 'time';
  const hasWeight = selectedHistory.some((h) => h.sets.some((s) => (s.weightKg ?? 0) > 0));
  const chartMetrics: ('weight' | '1rm' | 'reps')[] = !hasWeight
    ? ['reps']
    : isTimed
      ? ['weight', 'reps']
      : ['weight', '1rm', 'reps'];
  const metric = chartMetrics.includes(chartMetric) ? chartMetric : chartMetrics[0];

  const chartPoints = useMemo(() => {
    if (!selectedEx) return [];
    return [...selectedHistory]
      .reverse()
      .map((entry) => {
        const label = formatDateShort(entry.session.date);
        if (metric === 'weight') {
          const maxW = entry.sets.reduce((m, s) => Math.max(m, s.weightKg ?? 0), 0);
          return { label, value: maxW };
        }
        if (metric === '1rm') {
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
  }, [selectedEx, selectedHistory, metric]);

  const sameName = findSameName(state.exercises, newName);

  const openNewSheet = (name: string) => {
    setNewName(name);
    if (muscleFilter !== 'all') setNewMuscle(muscleFilter);
    setShowNewSheet(true);
  };

  const handleCreateExercise = () => {
    if (!newName.trim() || sameName) return;
    const created = store.addExercise({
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
    // Se abre el ejercicio creado, así se ve que quedó guardado.
    setSelectedExId(created.id);
  };

  const parseNumber = (text: string) => (text.trim() === '' ? null : Number(text.replace(',', '.')));
  const validNumber = (n: number | null) => n === null || (Number.isFinite(n) && n >= 0);
  const confirmValid =
    !confirmingSet ||
    (validNumber(parseNumber(confirmingSet.weight)) && validNumber(parseNumber(confirmingSet.repsOrTime)));

  const handleSaveConfirmSet = () => {
    if (!confirmingSet || !confirmValid) return;
    const w = parseNumber(confirmingSet.weight);
    const raw = parseNumber(confirmingSet.repsOrTime);
    const v = raw === null ? null : Math.round(raw);

    store.updateLoggedSet(confirmingSet.sessionId, confirmingSet.setId, {
      weightKg: w,
      ...(confirmingSet.isTime
        ? { durationSec: v }
        : { reps: v }),
      toConfirm: false,
      toConfirmReason: undefined,
    });
    setConfirmingSet(null);
  };

  return (
    <div className="stack-md">
      <div className="screen-header">
        <div>
          <h1 className="screen-title">{ej.title}</h1>
          <p className="screen-subtitle">{ej.subtitle(state.exercises.length)}</p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => openNewSheet('')}
        >
          <Plus size={15} /> {ej.newButton}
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
          placeholder={ej.searchPlaceholder}
          aria-label={ej.searchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Filtro por músculo + filtro rápido "A confirmar" */}
      <div className="chip-scroll">
        {confirmExerciseCount > 0 && (
          <button
            type="button"
            className={`chip ${confirmOnly ? 'tone-warning' : ''}`}
            aria-pressed={confirmOnly}
            onClick={() => setOnlyToConfirm(!confirmOnly)}
          >
            <AlertCircle size={13} /> {ej.toConfirmFilter(confirmExerciseCount)}
          </button>
        )}
        <button
          type="button"
          className={`chip ${muscleFilter === 'all' && !confirmOnly ? 'active' : ''}`}
          aria-pressed={muscleFilter === 'all' && !confirmOnly}
          onClick={() => {
            setMuscleFilter('all');
            setOnlyToConfirm(false);
          }}
        >
          {ej.all(state.exercises.length)}
        </button>
        {(Object.keys(t.muscles) as MuscleGroup[]).map((m) => (
          <button
            key={m}
            type="button"
            className={`chip ${muscleFilter === m ? 'active' : ''}`}
            aria-pressed={muscleFilter === m}
            onClick={() => setMuscleFilter(m)}
          >
            {t.muscles[m]}
          </button>
        ))}
      </div>

      {/* Lista de ejercicios */}
      <div className="stack-xs card-grid">
        {filtered.length === 0 && (
          <div className="glass-card-compact stack-sm" style={{ textAlign: 'center', padding: 20 }}>
            <div className="text-sm text-muted">
              {ej.noResults}
            </div>
            {(muscleFilter !== 'all' || confirmOnly) && (
              <button
                type="button"
                className="btn btn-sm btn-glass"
                style={{ alignSelf: 'center' }}
                onClick={() => {
                  setMuscleFilter('all');
                  setOnlyToConfirm(false);
                }}
              >
                {ej.clearFilters}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              style={{ alignSelf: 'center' }}
              onClick={() => openNewSheet(query.trim())}
            >
              <Plus size={15} /> {ej.createNamed(query.trim() || ej.newExerciseFallback)}
            </button>
          </div>
        )}

        {filtered.map((ex) => {
          const rec = records[ex.id];
          const meta = exerciseMeta.get(ex.id);
          const sessionsCount = meta?.sessionsCount ?? 0;
          const hasConfirm = meta?.hasConfirm ?? false;
          const hasPain = meta?.hasPain ?? false;
          const english = englishName(ex, lang);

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
                    {english ? `${english} · ` : ''}
                    {t.muscles[ex.primaryMuscle]} · {t.equipment[ex.equipment]}
                  </div>
                </div>
                {rec || meta?.best ? (
                  <div className="solid-metric-pill text-xs">
                    {rec ? fw(rec.bestWeightKg) : meta?.best}
                  </div>
                ) : (
                  sessionsCount === 0 && (
                    <span className="text-xs text-muted">{ej.noRecord}</span>
                  )
                )}
              </div>

              {(hasTechnique(ex.id) || rec || sessionsCount > 0 || hasConfirm || hasPain) && (
                <div className="chip-row" style={{ marginTop: 8 }}>
                  {hasTechnique(ex.id) && (
                    <span className="badge badge-info">
                      <PlayCircle size={12} /> {techniqueLabel(lang)}
                    </span>
                  )}
                  {rec && rec.best1RM > 0 && (
                    <span className="badge badge-info">{ej.est1rmBadge(fw(rec.best1RM))}</span>
                  )}
                  {sessionsCount > 0 && (
                    <span className="badge badge-muted">{t.common.sessions(sessionsCount)}</span>
                  )}
                  {hasConfirm && (
                    <span className="badge badge-warning">
                      <AlertCircle size={11} /> {t.common.toConfirm}
                    </span>
                  )}
                  {hasPain && (
                    <span className="badge badge-danger">
                      <AlertTriangle size={11} /> {ej.painLogged}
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
        key={selectedExId ?? 'none'}
        closeLabel={t.common.close}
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
              {englishName(selectedEx, lang) && (
                <span className="badge badge-muted">{englishName(selectedEx, lang)}</span>
              )}
              <span className="badge badge-info">{t.muscles[selectedEx.primaryMuscle]}</span>
              <span className="badge badge-muted">{t.equipment[selectedEx.equipment]}</span>
              <span className="badge badge-muted">{t.measureTypes[selectedEx.measureType]}</span>
            </div>

            {hasTechnique(selectedEx.id) && <TechniquePanel exercise={selectedEx} language={lang} />}

            {/* Récords y esfuerzo promedio en alto contraste */}
            <div className="grid-3">
              <div className="solid-metric-box">
                <span className="font-bold" style={{ fontSize: 20 }}>
                  {records[selectedEx.id]
                    ? fw(records[selectedEx.id].bestWeightKg)
                    : exerciseMeta.get(selectedEx.id)?.best ?? '—'}
                </span>
                <span className="solid-unit">
                  <Award size={11} style={{ verticalAlign: 'middle' }} />{' '}
                  {records[selectedEx.id] || !exerciseMeta.get(selectedEx.id)?.best
                    ? ej.bestWeight
                    : isTimed
                      ? ej.bestTime
                      : ej.bestReps}
                </span>
              </div>
              <div className="solid-metric-box">
                <span className="font-bold" style={{ fontSize: 20 }}>
                  {records[selectedEx.id] && records[selectedEx.id].best1RM > 0
                    ? fw(records[selectedEx.id].best1RM)
                    : '—'}
                </span>
                <span className="solid-unit">{ej.est1rm}</span>
              </div>
              <div className="solid-metric-box">
                <span className="font-bold" style={{ fontSize: 20 }}>
                  {selectedAvgEffort !== null ? `${formatNumber(selectedAvgEffort, lang)}/10` : '—'}
                </span>
                <span className="solid-unit">{ej.avgEffort}</span>
              </div>
            </div>

            {/* Sugerencia para la próxima vez */}
            <div className="glass-soft" style={{ padding: '12px 13px' }}>
              <div className="row-between">
                <span className="row-center font-bold text-sm">
                  <TrendingUp size={16} color="var(--accent-primary)" /> {ej.nextTime}
                </span>
                <span
                  className={`badge ${
                    selectedSuggestion.action === 'increase' ? 'badge-success' : 'badge-info'
                  }`}
                >
                  {selectedSuggestion.recommendedWeightKg !== null
                    ? fw(selectedSuggestion.recommendedWeightKg)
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
                  <AlertTriangle size={16} /> {ej.painTitle(painEvents.length)}
                </div>
                <div className="stack-xs" style={{ marginTop: 6 }}>
                  {painEvents.map((ev) => (
                    <div key={ev.set.id} className="text-xs">
                      <strong>{formatDateShort(ev.date)}</strong> · {fw(ev.set.weightKg)}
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
                    {ej.trend}
                  </span>
                  <div className="row-center">
                    {chartMetrics.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`chip ${metric === m ? 'active' : ''}`}
                        aria-pressed={metric === m}
                        style={{ minHeight: 44, padding: '4px 12px', fontSize: 12 }}
                        onClick={() => setChartMetric(m)}
                      >
                        {m === 'weight'
                          ? ej.chartWeight
                          : m === '1rm'
                            ? ej.chart1rm
                            : isTimed
                              ? t.common.seconds
                              : ej.chartReps}
                      </button>
                    ))}
                  </div>
                </div>
                <MiniChart
                  points={chartPoints}
                  unit={metric !== 'reps' ? 'kg' : isTimed ? 's' : ''}
                  accentColor={metric === '1rm' ? 'var(--chart-2)' : 'var(--chart-1)'}
                  emptyText={t.common.noChartData}
                  language={lang}
                />
              </div>
            )}

            {/* Reemplazos equivalentes */}
            {selectedEx.replacementIds.length > 0 && (
              <div>
                <div className="section-label">{ej.ifBusy}</div>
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
              <div className="section-label">{ej.history(selectedHistory.length)}</div>
              {selectedHistory.length === 0 && (
                <p className="text-xs text-muted">{ej.noHistory}</p>
              )}

              {selectedHistory.map(({ session, sets }) => {
                const rating = getExerciseRatingInSession(session, selectedEx.id);
                return (
                  <div key={session.id} className="glass-soft stack-xs" style={{ padding: '11px 12px' }}>
                    <div className="row-between">
                      <span className="font-bold text-sm">{formatDateShort(session.date)}</span>
                      <span className="text-xs text-muted">{session.routineDayName}</span>
                    </div>
                    {rating && (
                      <div className="chip-row">
                        {typeof rating.effort === 'number' && (
                          <span className="solid-metric-pill text-xs" title={t.effort[rating.effort]}>
                            {t.common.effortOutOf10(rating.effort)}
                          </span>
                        )}
                        {rating.enjoyment && (
                          <span
                            className={`badge ${
                              rating.enjoyment === 'liked'
                                ? 'badge-success'
                                : rating.enjoyment === 'disliked'
                                  ? 'badge-danger'
                                  : 'badge-muted'
                            }`}
                          >
                            {t.enjoyment[rating.enjoyment]}
                          </span>
                        )}
                      </div>
                    )}
                    {sets.map((s) => {
                      const rirLabel = s.rir ? t.rir[s.rir]?.short : undefined;
                      const isEditingThis = confirmingSet?.setId === s.id;
                      const isTime = selectedEx.measureType === 'time';
                      return (
                        <div key={s.id} className="stack-xs">
                          <div className="row-between text-xs">
                            <span className="tabular">
                              <strong>S{s.setNumber}:</strong>{' '}
                              {isTime
                                ? `${s.durationSec ?? '?'} s`
                                : `${fw(s.weightKg)} × ${s.reps ?? '?'}`}
                              {rirLabel ? ` · ${rirLabel}` : ''}
                            </span>
                            <div className="row-center">
                              {s.fatigue === 'pain' && (
                                <span className="badge badge-danger">{ej.pain}</span>
                              )}
                              {s.toConfirm && (
                                <button
                                  type="button"
                                  className="badge badge-warning"
                                  style={{ height: 44, padding: '0 14px' }}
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
                                  {t.common.confirm}
                                </button>
                              )}
                            </div>
                          </div>
                          {s.note && <div className="text-xs text-muted">“{s.note}”</div>}
                          {s.toConfirm && s.toConfirmReason && !isEditingThis && (
                            <div className="text-xs" style={{ color: 'var(--warning)' }}>
                              {ej.pending(s.toConfirmReason)}
                            </div>
                          )}
                          {isEditingThis && confirmingSet && (
                            <div className="grid-3" style={{ marginTop: 4 }}>
                              <input
                                inputMode="decimal"
                                className="input"
                                placeholder={t.common.weightKgPlaceholder}
                                aria-label={t.common.weightKgPlaceholder}
                                value={confirmingSet.weight}
                                onChange={(e) =>
                                  setConfirmingSet({ ...confirmingSet, weight: e.target.value })
                                }
                              />
                              <input
                                inputMode="decimal"
                                className="input"
                                placeholder={confirmingSet.isTime ? t.common.seconds : t.common.reps}
                                aria-label={confirmingSet.isTime ? t.common.seconds : t.common.reps}
                                value={confirmingSet.repsOrTime}
                                onChange={(e) =>
                                  setConfirmingSet({ ...confirmingSet, repsOrTime: e.target.value })
                                }
                              />
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                disabled={!confirmValid}
                                onClick={handleSaveConfirmSet}
                              >
                                <Check size={15} /> {t.common.ok}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* SHEET: NUEVO EJERCICIO */}
      <BottomSheet
        closeLabel={t.common.close}
        open={showNewSheet}
        title={ej.newTitle}
        onClose={() => setShowNewSheet(false)}
      >
        <div className="stack-sm">
          <div className="stack-xs">
            <label className="section-label" htmlFor="new-exercise-name">
              {t.common.name}
            </label>
            <input
              id="new-exercise-name"
              className="input"
              placeholder={ej.namePlaceholder}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            {sameName && (
              <div className="row-between text-sm" role="status">
                <span>{ej.sameName(sameName.name)}</span>
                <button
                  type="button"
                  className="btn btn-sm btn-glass"
                  onClick={() => {
                    setShowNewSheet(false);
                    setSelectedExId(sameName.id);
                  }}
                >
                  {ej.openIt}
                </button>
              </div>
            )}
          </div>

          <div className="stack-xs">
            <label className="section-label" htmlFor="new-exercise-muscle">
              {ej.primaryMuscle}
            </label>
            <select
              id="new-exercise-muscle"
              className="select"
              value={newMuscle}
              onChange={(e) => setNewMuscle(e.target.value as MuscleGroup)}
            >
              {(Object.keys(t.muscles) as MuscleGroup[]).map((m) => (
                <option key={m} value={m}>
                  {t.muscles[m]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid-2">
            <div className="stack-xs">
              <label className="section-label" htmlFor="new-exercise-equipment">
                {ej.equipmentLabel}
              </label>
              <select
                id="new-exercise-equipment"
                className="select"
                value={newEquip}
                onChange={(e) => setNewEquip(e.target.value as EquipmentType)}
              >
                {Object.entries(t.equipment).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="stack-xs">
              <label className="section-label" htmlFor="new-exercise-measure">
                {ej.measureLabel}
              </label>
              <select
                id="new-exercise-measure"
                className="select"
                value={newMeasure}
                onChange={(e) => setNewMeasure(e.target.value as MeasureType)}
              >
                <option value="reps">{t.measureTypes.reps}</option>
                <option value="reps_per_side">{t.measureTypes.reps_per_side}</option>
                <option value="time">{ej.measureTimeOption}</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            disabled={!newName.trim() || Boolean(sameName)}
            onClick={handleCreateExercise}
          >
            {ej.saveToCatalog}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
