import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Dumbbell,
  FileBarChart2,
  Flame,
  Play,
  Plus,
  RefreshCw,
  Search,
  SkipForward,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { useRestTimer } from '../hooks/useRestTimer';
import { useWakeLock } from '../hooks/useWakeLock';
import type { GymStore } from '../store/useGymStore';
import type {
  BlockMode,
  Enjoyment,
  Exercise,
  FatigueType,
  LoggedSet,
  MuscleGroup,
  PlannedExercise,
  RirOption,
  RoutineDay,
  SessionBlock,
  SplitGroup,
  WheyTiming,
} from '../types/gym';
import {
  FATIGUE_OPTIONS,
  MUSCLE_LABELS,
  EFFORT_LABELS,
  RIR_OPTIONS,
  computeExerciseRecords,
  computeExerciseSuggestion,
  estimate1RM,
  formatDateShort,
  formatSeconds,
  formatTimeHM,
  formatWeight,
  getExerciseCriteriaWarning,
  getLastExercisePerformance,
  getSessionSetsByMuscle,
  getTodayISO,
  uid,
} from '../utils/calculations';

interface HoyScreenProps {
  store: GymStore;
  preselectedDayId?: string | null;
  onClearPreselectedDay?: () => void;
}

type GuideStep =
  | 'pick_exercise'
  | 'criteria_warning'
  | 'pick_mode'
  | 'pick_circuit'
  | 'pick_sets'
  | 'log_set'
  | 'rate_effort';

interface ActiveBlockDraft {
  blockId: string;
  mode: BlockMode;
  exerciseIds: string[];
  targetSets: number; // sets per exercise (or rounds in circuit)
  currentRound: number; // 1..targetSets
  currentExerciseIdx: number; // 0..exerciseIds.length-1
  setsLogged: LoggedSet[];
}

interface PersistedDraftState {
  sessionId: string;
  activeDraft: ActiveBlockDraft | null;
  skippedIds: string[];
}

const DRAFT_STORAGE_KEY = 'gymcito_active_draft_v1';

function loadPersistedDraft(sessionId: string | null): PersistedDraftState | null {
  if (!sessionId) return null;
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedDraftState;
    if (parsed && parsed.sessionId === sessionId) return parsed;
    return null;
  } catch {
    return null;
  }
}

function savePersistedDraft(payload: PersistedDraftState | null) {
  try {
    if (!payload) {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } else {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    // ignore
  }
}

export function HoyScreen({ store, preselectedDayId, onClearPreselectedDay }: HoyScreenProps) {
  const { state, activeRoutine, activeSession } = store;
  const wakeLocked = useWakeLock(Boolean(activeSession));
  const restTimer = useRestTimer();

  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises]
  );

  // Pre-session start state
  const recommendedDay = useMemo<RoutineDay | null>(() => {
    if (!activeRoutine || activeRoutine.days.length === 0) return null;
    if (preselectedDayId) {
      const found = activeRoutine.days.find((d) => d.id === preselectedDayId);
      if (found) return found;
    }
    const lastRoutineSession = state.sessions.find(
      (s) => s.routineId === activeRoutine.id && s.routineDayId
    );
    if (!lastRoutineSession) return activeRoutine.days[0];
    const lastIdx = activeRoutine.days.findIndex((d) => d.id === lastRoutineSession.routineDayId);
    if (lastIdx < 0) return activeRoutine.days[0];
    return activeRoutine.days[(lastIdx + 1) % activeRoutine.days.length];
  }, [activeRoutine, state.sessions, preselectedDayId]);

  const [selectedDayId, setSelectedDayId] = useState<string>(recommendedDay?.id ?? 'libre');
  const [freeSplit, setFreeSplit] = useState<SplitGroup>('upper');
  const [preAteBefore, setPreAteBefore] = useState<boolean>(true);
  const [preWheyBefore, setPreWheyBefore] = useState<boolean>(false);

  useEffect(() => {
    if (preselectedDayId) {
      setSelectedDayId(preselectedDayId);
      onClearPreselectedDay?.();
    } else if (recommendedDay && selectedDayId !== 'libre') {
      const exists = activeRoutine?.days.some((d) => d.id === selectedDayId);
      if (!exists) setSelectedDayId(recommendedDay.id);
    }
  }, [preselectedDayId, recommendedDay, activeRoutine, selectedDayId, onClearPreselectedDay]);

  // Live session elapsed time
  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    if (!activeSession) {
      setElapsedSec(0);
      return;
    }
    const update = () => {
      setElapsedSec(
        Math.max(0, Math.floor((Date.now() - new Date(activeSession.startTime).getTime()) / 1000))
      );
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [activeSession]);

  // Guided chat state machine — restored cleanly across tab switches / page reloads!
  const restored = useMemo(
    () => loadPersistedDraft(activeSession?.id ?? null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeSession?.id]
  );

  const [step, setStep] = useState<GuideStep>(() =>
    restored?.activeDraft ? 'log_set' : 'pick_exercise'
  );
  const [pendingExercise, setPendingExercise] = useState<Exercise | null>(null);
  const [warningText, setWarningText] = useState<string | null>(null);
  const [circuitSelection, setCircuitSelection] = useState<string[]>([]);
  const [circuitRounds, setCircuitRounds] = useState<number>(3);
  const [circuitSearch, setCircuitSearch] = useState('');
  const [activeDraft, setActiveDraft] = useState<ActiveBlockDraft | null>(
    () => restored?.activeDraft ?? null
  );
  const [skippedIds, setSkippedIds] = useState<string[]>(() => restored?.skippedIds ?? []);

  // Current set form values
  const [weightKg, setWeightKg] = useState<number>(20);
  const [editingWeightDirect, setEditingWeightDirect] = useState(false);
  const [weightDraftText, setWeightDraftText] = useState('');
  const [reps, setReps] = useState<number>(12);
  const [durationSec, setDurationSec] = useState<number>(30);
  const [rir, setRir] = useState<RirOption>('2');
  const [fatigue, setFatigue] = useState<FatigueType>('none');
  const [setNote, setSetNote] = useState<string>('');
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [showConfirmOptions, setShowConfirmOptions] = useState(false);

  // Search & sheets
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllExercises, setShowAllExercises] = useState(false);
  const [replacementFor, setReplacementFor] = useState<Exercise | null>(null);
  const [showPendingSheet, setShowPendingSheet] = useState(false);
  const [showSummarySheet, setShowSummarySheet] = useState(false);
  const [showFinishSheet, setShowFinishSheet] = useState(false);

  // Finish session form
  const [exhaustion, setExhaustion] = useState<number>(7);

  // Escala de esfuerzo: al cerrar cada bloque se pregunta cómo se sintió (1 a 10) y si gustó.
  const [pendingRating, setPendingRating] = useState<{ blockId: string; label: string } | null>(
    null
  );
  const [ratingEffort, setRatingEffort] = useState<number | null>(null);
  const [ratingEnjoyment, setRatingEnjoyment] = useState<Enjoyment | null>(null);
  const [sleepQuality, setSleepQuality] = useState<number>(7);
  const [finishAteBefore, setFinishAteBefore] = useState<boolean>(true);
  const [finishWhey, setFinishWhey] = useState<WheyTiming>('despues');
  const [finishNotes, setFinishNotes] = useState<string>('');

  // PR Toast
  const [prToast, setPrToast] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!prToast) return;
    const t = window.setTimeout(() => setPrToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [prToast]);

  // Persist active draft across tab navigation / reload
  useEffect(() => {
    if (!activeSession) {
      savePersistedDraft(null);
      return;
    }
    savePersistedDraft({
      sessionId: activeSession.id,
      activeDraft,
      skippedIds,
    });
  }, [activeSession, activeDraft, skippedIds]);

  // Sync on session switch/close
  useEffect(() => {
    if (!activeSession) {
      setStep('pick_exercise');
      setPendingExercise(null);
      setActiveDraft(null);
      setSkippedIds([]);
      setShowConfirmOptions(false);
      restTimer.stop();
      return;
    }

    setFinishAteBefore(activeSession.ateBefore ?? true);
    setFinishWhey(activeSession.wheyTiming ?? 'despues');

    const saved = loadPersistedDraft(activeSession.id);
    if (saved?.activeDraft) {
      // Verificar que el bloque aún exista en la sesión
      const exists = activeSession.blocks.some((b) => b.id === saved.activeDraft?.blockId);
      if (exists) {
        setActiveDraft(saved.activeDraft);
        setStep('log_set');
        const ex = exMap.get(
          saved.activeDraft.exerciseIds[saved.activeDraft.currentExerciseIdx]
        );
        if (ex) {
          const prevSet = [...saved.activeDraft.setsLogged]
            .reverse()
            .find((s) => s.exerciseId === ex.id);
          preloadSetDefaults(ex, prevSet);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession?.id]);

  // Auto scroll chat smoothly when messages arrive
  useEffect(() => {
    if (activeSession?.chatLog.length) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeSession?.chatLog.length]);

  const activeRoutineDay = useMemo<RoutineDay | null>(() => {
    if (!activeSession?.routineDayId) return null;
    for (const r of state.routines) {
      const found = r.days.find((d) => d.id === activeSession.routineDayId);
      if (found) return found;
    }
    return null;
  }, [activeSession, state.routines]);

  const completedExerciseIds = useMemo(() => {
    if (!activeSession) return new Set<string>();
    const ids = new Set<string>();
    for (const b of activeSession.blocks) {
      for (const s of b.sets) ids.add(s.exerciseId);
    }
    return ids;
  }, [activeSession]);

  const plannedByExerciseId = useMemo(() => {
    const map = new Map<string, PlannedExercise>();
    if (activeRoutineDay) {
      for (const p of activeRoutineDay.exercises) map.set(p.exerciseId, p);
    }
    return map;
  }, [activeRoutineDay]);

  const pendingRoutineExercises = useMemo(() => {
    if (!activeRoutineDay) return [];
    const remaining = activeRoutineDay.exercises.filter(
      (p) => !completedExerciseIds.has(p.exerciseId)
    );
    return remaining.sort((a, b) => {
      const aSkipped = skippedIds.includes(a.exerciseId) ? 1 : 0;
      const bSkipped = skippedIds.includes(b.exerciseId) ? 1 : 0;
      return aSkipped - bSkipped;
    });
  }, [activeRoutineDay, completedExerciseIds, skippedIds]);

  const exerciseUsageCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of state.sessions) {
      for (const b of s.blocks) {
        for (const st of b.sets) {
          counts.set(st.exerciseId, (counts.get(st.exerciseId) ?? 0) + 1);
        }
      }
    }
    return counts;
  }, [state.sessions]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...state.exercises]
      .filter((e) => {
        if (!q) return true;
        return (
          e.name.toLowerCase().includes(q) ||
          MUSCLE_LABELS[e.primaryMuscle].toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (exerciseUsageCount.get(b.id) ?? 0) - (exerciseUsageCount.get(a.id) ?? 0));
  }, [state.exercises, searchQuery, exerciseUsageCount]);

  // Circuit candidate list: today's exercises first, then searchable full catalog
  const circuitCandidates = useMemo(() => {
    const q = circuitSearch.trim().toLowerCase();
    const todayIds = new Set(activeRoutineDay?.exercises.map((e) => e.exerciseId) ?? []);
    return state.exercises
      .filter((e) => e.id !== pendingExercise?.id)
      .filter((e) => {
        if (!q) return true;
        return (
          e.name.toLowerCase().includes(q) ||
          MUSCLE_LABELS[e.primaryMuscle].toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aToday = todayIds.has(a.id) ? 1 : 0;
        const bToday = todayIds.has(b.id) ? 1 : 0;
        if (aToday !== bToday) return bToday - aToday;
        return (exerciseUsageCount.get(b.id) ?? 0) - (exerciseUsageCount.get(a.id) ?? 0);
      });
  }, [state.exercises, pendingExercise, circuitSearch, activeRoutineDay, exerciseUsageCount]);

  // Preload defaults for an exercise whenever starting a set
  const preloadSetDefaults = (exercise: Exercise, prevSetInBlock?: LoggedSet) => {
    setEditingWeightDirect(false);
    setShowConfirmOptions(false);
    if (prevSetInBlock) {
      setWeightKg(prevSetInBlock.weightKg ?? 0);
      setReps(prevSetInBlock.reps ?? exercise.defaultRepMax ?? 12);
      setDurationSec(prevSetInBlock.durationSec ?? exercise.defaultTimeSec ?? 30);
      setRir(prevSetInBlock.rir ?? '2');
      setFatigue('none');
      setSetNote('');
      setShowNoteInput(false);
      return;
    }

    const last = getLastExercisePerformance(exercise.id, state.sessions, activeSession?.id);
    const suggestion = computeExerciseSuggestion(exercise, state.sessions, activeSession?.id);
    const planned = plannedByExerciseId.get(exercise.id);

    if (suggestion.recommendedWeightKg !== null) {
      setWeightKg(suggestion.recommendedWeightKg);
    } else if (last && last.sets.length > 0) {
      const lastW = [...last.sets].reverse().find((s) => s.weightKg !== null)?.weightKg;
      setWeightKg(lastW ?? (exercise.equipment === 'peso_corporal' ? 0 : 20));
    } else {
      setWeightKg(exercise.equipment === 'peso_corporal' ? 0 : 20);
    }

    if (exercise.measureType === 'time') {
      const lastSec = last?.sets.find((s) => s.durationSec)?.durationSec;
      setDurationSec(planned?.targetTimeSec ?? lastSec ?? exercise.defaultTimeSec ?? 30);
    } else {
      const lastRep = last?.sets.find((s) => s.reps)?.reps;
      setReps(planned?.repMax ?? lastRep ?? exercise.defaultRepMax ?? 12);
    }

    setRir('2');
    setFatigue('none');
    setSetNote('');
    setShowNoteInput(false);
  };

  // Start workout handler
  const handleStartWorkout = () => {
    if (selectedDayId === 'libre') {
      store.startSession({
        routineDayName:
          freeSplit === 'upper'
            ? 'Sesión libre · Tren superior'
            : freeSplit === 'lower'
              ? 'Sesión libre · Tren inferior'
              : 'Sesión libre · Full body',
        splitGroup: freeSplit,
        ateBefore: preAteBefore,
        wheyTiming: preWheyBefore ? 'antes' : null,
      });
      return;
    }

    const day = activeRoutine?.days.find((d) => d.id === selectedDayId);
    store.startSession({
      routineId: activeRoutine?.id,
      routineDayId: day?.id,
      routineDayName: day?.name ?? 'Sesión del día',
      splitGroup: day?.splitGroup ?? 'full',
      ateBefore: preAteBefore,
      wheyTiming: preWheyBefore ? 'antes' : null,
    });
  };

  // Pick exercise -> check criteria warning -> pick mode
  const handlePickExercise = (exercise: Exercise, skipWarning = false) => {
    if (!activeSession) return;
    setPendingExercise(exercise);
    setReplacementFor(null);
    setShowPendingSheet(false);
    setCircuitSearch('');

    if (!skipWarning) {
      const warning = getExerciseCriteriaWarning(
        exercise,
        activeSession,
        state.exercises,
        state.profile.preferSplitUpperLower
      );
      if (warning) {
        setWarningText(warning);
        setStep('criteria_warning');
        return;
      }
    }

    setWarningText(null);
    setStep('pick_mode');
  };

  const handleChooseMode = (mode: BlockMode) => {
    if (!pendingExercise || !activeSession) return;
    if (mode === 'individual') {
      setStep('pick_sets');
    } else {
      setCircuitSelection([pendingExercise.id]);
      setCircuitRounds(3);
      setStep('pick_circuit');
    }
  };

  const startIndividualBlock = (numSets: number) => {
    if (!pendingExercise || !activeSession) return;
    const blockId = uid('blk');
    const block: SessionBlock = {
      id: blockId,
      order: activeSession.blocks.length + 1,
      mode: 'individual',
      exerciseIds: [pendingExercise.id],
      sets: [],
      startedAt: new Date().toISOString(),
    };
    store.addBlockToSession(activeSession.id, block);
    store.appendChatMessage(activeSession.id, {
      sender: 'user',
      text: `${pendingExercise.name} · Individual · ${numSets} series`,
    });
    const suggestion = computeExerciseSuggestion(
      pendingExercise,
      state.sessions,
      activeSession.id
    );
    store.appendChatMessage(activeSession.id, {
      sender: 'app',
      text: `Vamos con ${pendingExercise.name}.`,
      detail: `Objetivo: ${
        suggestion.recommendedWeightKg !== null
          ? `${formatWeight(suggestion.recommendedWeightKg)} · `
          : ''
      }${suggestion.recommendedReps}.`,
    });

    setActiveDraft({
      blockId,
      mode: 'individual',
      exerciseIds: [pendingExercise.id],
      targetSets: numSets,
      currentRound: 1,
      currentExerciseIdx: 0,
      setsLogged: [],
    });
    preloadSetDefaults(pendingExercise);
    setStep('log_set');
  };

  const startCircuitBlock = () => {
    if (!activeSession || circuitSelection.length === 0) return;
    const blockId = uid('blk');
    const block: SessionBlock = {
      id: blockId,
      order: activeSession.blocks.length + 1,
      mode: 'circuit',
      rounds: circuitRounds,
      exerciseIds: circuitSelection,
      sets: [],
      startedAt: new Date().toISOString(),
    };
    store.addBlockToSession(activeSession.id, block);
    const names = circuitSelection.map((id) => exMap.get(id)?.name ?? id).join(' + ');
    store.appendChatMessage(activeSession.id, {
      sender: 'user',
      text: `Circuito (${circuitRounds} vueltas): ${names}`,
    });
    const firstEx = exMap.get(circuitSelection[0])!;
    setActiveDraft({
      blockId,
      mode: 'circuit',
      exerciseIds: circuitSelection,
      targetSets: circuitRounds,
      currentRound: 1,
      currentExerciseIdx: 0,
      setsLogged: [],
    });
    preloadSetDefaults(firstEx);
    setStep('log_set');
  };

  const currentExercise = useMemo<Exercise | null>(() => {
    if (!activeDraft) return null;
    const id = activeDraft.exerciseIds[activeDraft.currentExerciseIdx];
    return exMap.get(id) ?? null;
  }, [activeDraft, exMap]);

  const previousSetForCurrentExercise = useMemo<LoggedSet | undefined>(() => {
    if (!activeDraft || !currentExercise) return undefined;
    const matching = activeDraft.setsLogged.filter((s) => s.exerciseId === currentExercise.id);
    return matching[matching.length - 1];
  }, [activeDraft, currentExercise]);

  const handleCopyPreviousSet = () => {
    if (!previousSetForCurrentExercise || !currentExercise) return;
    preloadSetDefaults(currentExercise, previousSetForCurrentExercise);
  };

  const finishCurrentBlock = (finalSets: LoggedSet[], draft: ActiveBlockDraft) => {
    if (!activeSession) return;
    store.completeBlock(activeSession.id, draft.blockId);

    const lines: string[] = [];
    for (const exId of draft.exerciseIds) {
      const ex = exMap.get(exId);
      if (!ex) continue;
      const exSets = finalSets.filter((s) => s.exerciseId === exId);
      if (exSets.length === 0) continue;

      const tempSessions = state.sessions.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              blocks: s.blocks.map((b) =>
                b.id === draft.blockId ? { ...b, sets: finalSets } : b
              ),
            }
          : s
      );
      const nextSug = computeExerciseSuggestion(ex, tempSessions);
      const weightsSummary = exSets
        .map((s) =>
          ex.measureType === 'time'
            ? `${s.durationSec ?? '?'}s${s.toConfirm ? '*' : ''}`
            : `${s.reps ?? '?'}×${formatWeight(s.weightKg)}${s.toConfirm ? '*' : ''}`
        )
        .join(' · ');

      lines.push(
        `${ex.name}: ${exSets.length} series (${weightsSummary}). Próxima vez: ${
          nextSug.recommendedWeightKg !== null ? `${formatWeight(nextSug.recommendedWeightKg)} · ` : ''
        }${nextSug.recommendedReps}.`
      );
    }

    const hasPain = finalSets.some((s) => s.fatigue === 'pain');
    store.appendChatMessage(activeSession.id, {
      sender: 'app',
      text: 'Bloque completado. Acá tenés el resumen y la sugerencia:',
      detail: lines.join('\n'),
      badge: hasPain ? 'Molestia registrada' : 'Listo para el siguiente',
      badgeTone: hasPain ? 'danger' : 'success',
    });

    setActiveDraft(null);
    setPendingExercise(null);
    setShowConfirmOptions(false);
    setPendingRating({
      blockId: draft.blockId,
      label: draft.exerciseIds
        .map((id) => exMap.get(id)?.name)
        .filter(Boolean)
        .join(' + '),
    });
    setRatingEffort(null);
    setRatingEnjoyment(null);
    setStep('rate_effort');
  };

  const handleSubmitRating = (skip = false) => {
    if (activeSession && pendingRating && !skip && (ratingEffort !== null || ratingEnjoyment)) {
      store.rateBlock(activeSession.id, pendingRating.blockId, {
        effort: ratingEffort,
        enjoyment: ratingEnjoyment,
      });
      const enjoymentText =
        ratingEnjoyment === 'liked'
          ? 'me gustó'
          : ratingEnjoyment === 'disliked'
            ? 'no me gustó'
            : ratingEnjoyment === 'neutral'
              ? 'más o menos'
              : null;
      store.appendChatMessage(activeSession.id, {
        sender: 'user',
        text: [
          ratingEffort !== null
            ? `Esfuerzo ${ratingEffort}/10 (${EFFORT_LABELS[ratingEffort].toLowerCase()})`
            : null,
          enjoymentText,
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }
    setPendingRating(null);
    setStep('pick_exercise');
  };

  const handleSaveSet = (confirmMode: 'none' | 'missing_reps' | 'missing_weight' | 'check_both' = 'none') => {
    if (!activeSession || !activeDraft || !currentExercise) return;

    const asIncomplete = confirmMode !== 'none';
    const existingForEx = activeDraft.setsLogged.filter(
      (s) => s.exerciseId === currentExercise.id
    ).length;
    const setNumber = existingForEx + 1;

    const priorRecords = computeExerciseRecords(state.sessions);
    const prevRec = priorRecords[currentExercise.id];

    const savedWeight = confirmMode === 'missing_weight' ? null : weightKg;
    const savedReps =
      currentExercise.measureType === 'time'
        ? null
        : confirmMode === 'missing_reps'
          ? null
          : reps;
    const savedTime =
      currentExercise.measureType === 'time'
        ? confirmMode === 'missing_reps'
          ? null
          : durationSec
        : null;

    const confirmReason =
      confirmMode === 'missing_reps'
        ? 'Repeticiones/tiempo sin anotar'
        : confirmMode === 'missing_weight'
          ? 'Peso sin anotar'
          : confirmMode === 'check_both'
            ? 'Peso y reps a confirmar'
            : undefined;

    const newSet: LoggedSet = {
      id: uid('set'),
      exerciseId: currentExercise.id,
      setNumber,
      roundNumber: activeDraft.mode === 'circuit' ? activeDraft.currentRound : undefined,
      weightKg: savedWeight,
      reps: savedReps,
      durationSec: savedTime,
      rir,
      fatigue,
      note: setNote.trim() || undefined,
      timestamp: new Date().toISOString(),
      toConfirm: asIncomplete,
      toConfirmReason: confirmReason,
    };

    // Detect PR (solo cuando no es fallo de <=3 reps y tiene datos completos)
    let prMessage: string | null = null;
    if (
      !asIncomplete &&
      savedWeight &&
      savedWeight > 0 &&
      savedReps &&
      savedReps > 0 &&
      !(rir === 'fail' && savedReps <= 3)
    ) {
      const est = estimate1RM(savedWeight, savedReps);
      if (prevRec) {
        if (savedWeight > prevRec.bestWeightKg) {
          prMessage = `¡Nuevo récord de peso en ${currentExercise.name}! ${formatWeight(savedWeight)} × ${savedReps}`;
        } else if (est > prevRec.best1RM + 0.4) {
          prMessage = `¡Nuevo 1RM estimado en ${currentExercise.name}! ${est} kg`;
        }
      }
    }

    const nextSetsLogged = [...activeDraft.setsLogged, newSet];
    const isLastExInRound = activeDraft.currentExerciseIdx >= activeDraft.exerciseIds.length - 1;
    const isLastRound = activeDraft.currentRound >= activeDraft.targetSets;
    const isBlockDone = isLastExInRound && isLastRound;

    store.appendSetToBlock(activeSession.id, activeDraft.blockId, newSet, isBlockDone);

    const rirLabel = RIR_OPTIONS.find((r) => r.value === rir)?.label ?? '';
    const fatLabel = FATIGUE_OPTIONS.find((f) => f.value === fatigue)?.label ?? '';
    const metricText =
      currentExercise.measureType === 'time'
        ? `${savedTime ?? '?'} s${savedWeight ? ` · ${formatWeight(savedWeight)}` : ''}`
        : `${formatWeight(savedWeight)} × ${savedReps ?? '?'}${
            currentExercise.measureType === 'reps_per_side' ? ' c/lado' : ''
          }`;

    store.appendChatMessage(activeSession.id, {
      sender: 'user',
      text: `${currentExercise.name} · S${setNumber}: ${metricText}`,
      detail: `${rirLabel}${fatigue !== 'none' ? ` · ${fatLabel}` : ''}${
        setNote.trim() ? ` · "${setNote.trim()}"` : ''
      }`,
      badge:
        prMessage
          ? 'NUEVO RÉCORD'
          : fatigue === 'pain'
            ? 'Molestia / dolor'
            : asIncomplete
              ? 'A confirmar'
              : undefined,
      badgeTone:
        prMessage
          ? 'success'
          : fatigue === 'pain'
            ? 'danger'
            : asIncomplete
              ? 'warning'
              : undefined,
    });

    if (prMessage) {
      setPrToast(prMessage);
    }

    // Start automatic rest timer
    const planned = plannedByExerciseId.get(currentExercise.id);
    const restSec = planned?.restSec ?? currentExercise.defaultRestSec ?? 90;
    restTimer.start(restSec);
    setShowConfirmOptions(false);

    if (isBlockDone) {
      finishCurrentBlock(nextSetsLogged, activeDraft);
      return;
    }

    const nextIdx = isLastExInRound ? 0 : activeDraft.currentExerciseIdx + 1;
    const nextRound = isLastExInRound ? activeDraft.currentRound + 1 : activeDraft.currentRound;
    const updatedDraft: ActiveBlockDraft = {
      ...activeDraft,
      currentExerciseIdx: nextIdx,
      currentRound: nextRound,
      setsLogged: nextSetsLogged,
    };
    setActiveDraft(updatedDraft);

    const nextEx = exMap.get(updatedDraft.exerciseIds[nextIdx])!;
    const prevForNextEx = [...nextSetsLogged].reverse().find((s) => s.exerciseId === nextEx.id);
    preloadSetDefaults(nextEx, prevForNextEx);
  };

  const handleUndoLastSet = () => {
    if (!activeSession || !activeDraft || activeDraft.setsLogged.length === 0) return;
    store.removeLastSetFromBlock(activeSession.id, activeDraft.blockId);

    const prevIdx =
      activeDraft.currentExerciseIdx === 0
        ? activeDraft.exerciseIds.length - 1
        : activeDraft.currentExerciseIdx - 1;
    const prevRound =
      activeDraft.currentExerciseIdx === 0
        ? Math.max(1, activeDraft.currentRound - 1)
        : activeDraft.currentRound;
    const trimmedSets = activeDraft.setsLogged.slice(0, -1);
    const removed = activeDraft.setsLogged[activeDraft.setsLogged.length - 1];

    setActiveDraft({
      ...activeDraft,
      currentExerciseIdx: prevIdx,
      currentRound: prevRound,
      setsLogged: trimmedSets,
    });

    const ex = exMap.get(activeDraft.exerciseIds[prevIdx]);
    if (ex) preloadSetDefaults(ex, removed);
  };

  const handleAddExtraSet = () => {
    if (!activeDraft) return;
    setActiveDraft({ ...activeDraft, targetSets: activeDraft.targetSets + 1 });
  };

  const handleFinishBlockEarly = () => {
    if (!activeDraft || !activeSession) return;
    if (activeDraft.setsLogged.length === 0) {
      // Limpiar bloque huérfano vacío
      store.removeBlockFromSession(activeSession.id, activeDraft.blockId);
      setActiveDraft(null);
      setPendingExercise(null);
      setStep('pick_exercise');
      return;
    }
    finishCurrentBlock(activeDraft.setsLogged, activeDraft);
  };

  const handleSkipMachine = (exerciseId: string) => {
    if (activeDraft && activeSession && activeDraft.setsLogged.length === 0) {
      store.removeBlockFromSession(activeSession.id, activeDraft.blockId);
      setActiveDraft(null);
      setStep('pick_exercise');
    }
    setSkippedIds((prev) => (prev.includes(exerciseId) ? prev : [...prev, exerciseId]));
    setReplacementFor(null);
  };

  const handleConfirmFinishSession = () => {
    if (!activeSession) return;
    store.finishSession(activeSession.id, {
      exhaustion,
      sleepQuality,
      ateBefore: finishAteBefore,
      wheyTiming: finishWhey,
      notes: finishNotes.trim() || undefined,
    });
    savePersistedDraft(null);
    setShowFinishSheet(false);
    setFinishNotes('');
    restTimer.stop();
  };

  const commitDirectWeight = () => {
    const parsed = Number(weightDraftText.trim().replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 600) {
      setWeightKg(Math.round(parsed * 2) / 2);
    }
    setEditingWeightDirect(false);
  };

  // Daily protein check for today
  const todayIso = getTodayISO();
  const todayProtein = state.proteinLogs.find((p) => p.date === todayIso);

  // ==============================================================
  // RENDER: NO ACTIVE SESSION (START SCREEN)
  // ==============================================================
  if (!activeSession) {
    const lastSession = state.sessions[0];
    return (
      <div className="stack-md">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Hoy</h1>
            <p className="screen-subtitle">
              Hola {state.profile.name} · listo para registrar tu sesión
            </p>
          </div>
          <span className="badge badge-info">Local · Offline</span>
        </div>

        {/* Chequeo diario de proteína */}
        <div className="glass-card-compact row-between">
          <div>
            <div className="font-bold text-sm">
              Proteína hoy ({state.profile.proteinGoalMin}–{state.profile.proteinGoalMax} g)
            </div>
            <div className="text-xs text-muted">Todos los días, también descanso</div>
          </div>
          <div className="row-center">
            <button
              type="button"
              className={`chip ${todayProtein?.reachedGoal === true ? 'tone-success' : ''}`}
              onClick={() => store.toggleProteinForDate(todayIso, true)}
            >
              <Check size={14} /> Sí
            </button>
            <button
              type="button"
              className={`chip ${todayProtein?.reachedGoal === false ? 'tone-warning' : ''}`}
              onClick={() => store.toggleProteinForDate(todayIso, false)}
            >
              <X size={14} /> No
            </button>
          </div>
        </div>

        {/* Selector de día para arrancar */}
        <div className="glass-card stack-md">
          <div>
            <div className="section-label">Nueva sesión</div>
            <div className="font-bold" style={{ fontSize: 17 }}>
              {activeRoutine?.name}
            </div>
            <div className="text-xs text-muted" style={{ marginTop: 2 }}>
              Elegí el día de rutina o una sesión libre
            </div>
          </div>

          <div className="stack-xs">
            {activeRoutine?.days.map((day) => {
              const isSelected = selectedDayId === day.id;
              const isRecommended = recommendedDay?.id === day.id;
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setSelectedDayId(day.id)}
                  className="glass-soft"
                  style={{
                    padding: '12px 14px',
                    textAlign: 'left',
                    borderColor: isSelected ? 'var(--accent-primary)' : undefined,
                    background: isSelected ? 'rgba(56, 189, 248, 0.14)' : undefined,
                  }}
                >
                  <div className="row-between">
                    <span className="font-bold">{day.name}</span>
                    <div className="row-center">
                      {isRecommended && <span className="badge badge-info">Toca hoy</span>}
                      <span className="text-xs text-muted">
                        {day.exercises.length} ejercicios
                      </span>
                    </div>
                  </div>
                  <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                    {day.exercises
                      .slice(0, 4)
                      .map((p) => exMap.get(p.exerciseId)?.name)
                      .filter(Boolean)
                      .join(' · ')}
                    {day.exercises.length > 4 ? ` +${day.exercises.length - 4}` : ''}
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSelectedDayId('libre')}
              className="glass-soft"
              style={{
                padding: '12px 14px',
                textAlign: 'left',
                borderColor: selectedDayId === 'libre' ? 'var(--accent-primary)' : undefined,
                background: selectedDayId === 'libre' ? 'rgba(56, 189, 248, 0.14)' : undefined,
              }}
            >
              <div className="row-between">
                <span className="font-bold">Sesión libre</span>
                <span className="text-xs text-muted">Armala sobre la marcha</span>
              </div>
            </button>
          </div>

          {selectedDayId === 'libre' && (
            <div className="chip-row">
              {(['upper', 'lower', 'full'] as SplitGroup[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className={`chip ${freeSplit === sp ? 'active' : ''}`}
                  onClick={() => setFreeSplit(sp)}
                >
                  {sp === 'upper' ? 'Tren superior' : sp === 'lower' ? 'Tren inferior' : 'Full body'}
                </button>
              ))}
            </div>
          )}

          {/* Pre-sesión en 2 toques */}
          <div className="grid-2">
            <button
              type="button"
              className={`btn btn-sm ${preAteBefore ? 'btn-success' : 'btn-glass'}`}
              onClick={() => setPreAteBefore((v) => !v)}
            >
              {preAteBefore ? 'Comí antes: Sí' : 'En ayunas'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${preWheyBefore ? 'btn-success' : 'btn-glass'}`}
              onClick={() => setPreWheyBefore((v) => !v)}
            >
              {preWheyBefore ? 'Whey antes: Sí' : 'Whey antes: No'}
            </button>
          </div>

          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            onClick={handleStartWorkout}
          >
            <Play size={19} fill="currentColor" />
            Empezar sesión
          </button>
        </div>

        {/* Última sesión */}
        {lastSession && (
          <div className="glass-card-compact stack-xs">
            <div className="row-between">
              <span className="section-label" style={{ margin: 0 }}>
                Última sesión
              </span>
              <span className="text-xs text-muted">{formatDateShort(lastSession.date)}</span>
            </div>
            <div className="font-bold">{lastSession.routineDayName}</div>
            <div className="text-xs text-secondary">
              {lastSession.blocks.reduce((a, b) => a + b.sets.length, 0)} series ·{' '}
              {lastSession.durationMin ? `${lastSession.durationMin} min` : 'Duración sin cerrar'} ·{' '}
              {lastSession.ateBefore === false ? 'En ayunas' : 'Con comida previa'}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==============================================================
  // RENDER: ACTIVE SESSION (CHAT-GUIDED LOGGER)
  // ==============================================================
  const sessionMuscleCounts = getSessionSetsByMuscle(activeSession, state.exercises);
  const totalSessionSets = activeSession.blocks.reduce((a, b) => a + b.sets.length, 0);
  const nonEmptyBlocks = activeSession.blocks.filter((b) => b.sets.length > 0);

  const currentLastPerf = currentExercise
    ? getLastExercisePerformance(currentExercise.id, state.sessions, activeSession.id)
    : null;
  const currentSuggestion = currentExercise
    ? computeExerciseSuggestion(currentExercise, state.sessions, activeSession.id)
    : null;
  const currentPlanned = currentExercise ? plannedByExerciseId.get(currentExercise.id) : undefined;

  const weightStepSmall = currentExercise?.equipment === 'mancuernas' && weightKg < 10 ? 1 : 2.5;
  const repPresets =
    currentExercise?.measureType === 'time' ? [20, 30, 45, 60] : [6, 8, 10, 12, 15, 20];
  const restPct =
    restTimer.totalSec > 0
      ? Math.max(0, Math.min(100, (restTimer.remainingSec / restTimer.totalSec) * 100))
      : 0;

  return (
    <div className="stack-md">
      {prToast && (
        <div className="pr-toast" role="status">
          <Award size={22} />
          <span>{prToast}</span>
        </div>
      )}

      {/* STICKY HUD */}
      <div className="session-hud">
        <div className="row-between">
          <div>
            <div className="row-center">
              <span className="font-bold" style={{ fontSize: 15 }}>
                {activeSession.routineDayName}
              </span>
              {wakeLocked && (
                <span className="badge badge-success" title="La pantalla no se apaga">
                  <Sun size={11} /> Activa
                </span>
              )}
            </div>
            <div className="text-xs text-muted tabular">
              Inicio {formatTimeHM(activeSession.startTime)} · {formatSeconds(elapsedSec)} ·{' '}
              {totalSessionSets} series
            </div>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => setShowFinishSheet(true)}
          >
            Terminar
          </button>
        </div>

        {/* Comandos rápidos */}
        <div className="chip-scroll">
          <button type="button" className="chip" onClick={() => setShowPendingSheet(true)}>
            <ClipboardList size={14} /> ¿Qué me falta?
          </button>
          <button type="button" className="chip" onClick={() => setShowSummarySheet(true)}>
            <FileBarChart2 size={14} /> Dame el resumen
          </button>
          {restTimer.status === 'idle' && (
            <>
              <button type="button" className="chip" onClick={() => restTimer.start(90)}>
                <Timer size={14} /> 1:30
              </button>
              <button type="button" className="chip" onClick={() => restTimer.start(120)}>
                <Timer size={14} /> 2:00
              </button>
            </>
          )}
        </div>

        {/* Temporizador de descanso automático con barra visual */}
        {restTimer.status !== 'idle' && (
          <div className={`rest-timer-bar ${restTimer.status === 'done' ? 'done' : ''}`}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="row-between" style={{ gap: 8 }}>
                <div className="row-center">
                  <Timer
                    size={18}
                    color={
                      restTimer.status === 'done' ? 'var(--success)' : 'var(--accent-primary)'
                    }
                  />
                  <div>
                    <div className="text-xs text-muted">
                      {restTimer.status === 'done' ? 'Descanso completo' : 'Descanso'}
                    </div>
                    <div className="font-bold tabular" style={{ fontSize: 20, lineHeight: 1.1 }}>
                      {restTimer.status === 'done'
                        ? '¡A la siguiente!'
                        : formatSeconds(restTimer.remainingSec)}
                    </div>
                  </div>
                </div>
                <div className="row-center">
                  <button
                    type="button"
                    className="btn btn-sm btn-glass"
                    onClick={() => restTimer.adjust(-15)}
                  >
                    -15s
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-glass"
                    onClick={() => restTimer.adjust(15)}
                  >
                    +15s
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-glass"
                    onClick={restTimer.stop}
                    aria-label="Cerrar descanso"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              {restTimer.status === 'running' && (
                <div className="bar-track" style={{ marginTop: 7, height: 5 }}>
                  <div className="bar-fill" style={{ width: `${restPct}%` }} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* HISTORIAL TIPO CHAT DE LA SESIÓN */}
      <div className="chat-feed">
        {activeSession.chatLog.map((msg) => (
          <div key={msg.id} className={`chat-bubble ${msg.sender}`}>
            <div className="row-between" style={{ gap: 8 }}>
              <span className="font-bold">{msg.text}</span>
              {msg.badge && (
                <span className={`badge badge-${msg.badgeTone ?? 'info'}`}>{msg.badge}</span>
              )}
            </div>
            {msg.detail && (
              <div className="text-xs text-secondary" style={{ whiteSpace: 'pre-line' }}>
                {msg.detail}
              </div>
            )}
            <span className="chat-time">{formatTimeHM(msg.timestamp)}</span>
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      {/* PANEL INTERACTIVO GUIADO (SIN TECLADO) */}
      <div className="glass-card stack-md" style={{ borderColor: 'rgba(56, 189, 248, 0.34)' }}>
        {/* PASO 1: ¿QUÉ HICISTE? */}
        {step === 'rate_effort' && pendingRating && (
          <div className="stack-md">
            <div className="row-between">
              <div>
                <div className="section-label">Escala de esfuerzo · {pendingRating.label}</div>
                <div className="font-bold" style={{ fontSize: 17 }}>
                  ¿Qué tal lo sentiste? ¿Te costó mucho?
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-glass"
                onClick={() => handleSubmitRating(true)}
              >
                Omitir
              </button>
            </div>
            <div className="grid-5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`btn ${ratingEffort === n ? 'btn-primary' : 'btn-solid'}`}
                  style={{ minHeight: 52, fontSize: 18 }}
                  aria-pressed={ratingEffort === n}
                  onClick={() => setRatingEffort(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="text-xs text-muted">
              {ratingEffort !== null
                ? `${ratingEffort}/10 · ${EFFORT_LABELS[ratingEffort]}`
                : '1 = muy fácil · 10 = esfuerzo máximo'}
            </div>
            <div>
              <div className="section-label">¿Te gustó el ejercicio?</div>
              <div className="grid-3" style={{ marginTop: 8 }}>
                {(
                  [
                    ['liked', 'Me gustó'],
                    ['neutral', 'Más o menos'],
                    ['disliked', 'No me gustó'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`btn ${ratingEnjoyment === value ? 'btn-primary' : 'btn-solid'}`}
                    aria-pressed={ratingEnjoyment === value}
                    onClick={() => setRatingEnjoyment(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-lg btn-full btn-primary"
              disabled={ratingEffort === null && ratingEnjoyment === null}
              onClick={() => handleSubmitRating()}
            >
              Guardar y seguir
            </button>
          </div>
        )}

        {step === 'pick_exercise' && (
          <div className="stack-sm">
            <div>
              <div className="section-label">Paso 1</div>
              <div className="font-bold" style={{ fontSize: 17 }}>
                ¿Qué ejercicio hacés ahora?
              </div>
            </div>

            {activeRoutineDay && pendingRoutineExercises.length === 0 && totalSessionSets > 0 && (
              <div
                className="glass-soft row-between"
                style={{
                  padding: '12px 13px',
                  borderColor: 'var(--success-border)',
                  background: 'var(--success-bg)',
                }}
              >
                <div className="row-center text-sm font-bold" style={{ color: 'var(--success)' }}>
                  <Sparkles size={17} /> ¡Completaste todo {activeRoutineDay.name}!
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setShowFinishSheet(true)}
                >
                  Cerrar sesión
                </button>
              </div>
            )}

            {/* Ejercicios del día primero */}
            {pendingRoutineExercises.length > 0 && (
              <div className="stack-xs">
                <div className="text-xs text-muted">Pendientes de {activeRoutineDay?.name}</div>
                {pendingRoutineExercises.map((planned) => {
                  const ex = exMap.get(planned.exerciseId);
                  if (!ex) return null;
                  const sug = computeExerciseSuggestion(ex, state.sessions, activeSession.id);
                  const last = getLastExercisePerformance(ex.id, state.sessions, activeSession.id);
                  const lastWeight =
                    last?.sets.reduce((m, s) => Math.max(m, s.weightKg ?? 0), 0) || null;
                  const isSkipped = skippedIds.includes(ex.id);
                  return (
                    <div
                      key={planned.id}
                      className="glass-soft"
                      style={{
                        padding: '11px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        opacity: isSkipped ? 0.72 : 1,
                      }}
                    >
                      <button
                        type="button"
                        style={{ flex: 1, textAlign: 'left' }}
                        onClick={() => handlePickExercise(ex)}
                      >
                        <div className="row-center">
                          <span className="font-bold">{ex.name}</span>
                          {isSkipped && <span className="badge badge-muted">Saltado</span>}
                        </div>
                        <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                          Plan: {planned.sets}×
                          {planned.targetTimeSec
                            ? `${planned.targetTimeSec}s`
                            : `${planned.repMin ?? 8}–${planned.repMax ?? 12}`}
                          {lastWeight !== null ? ` · Últ: ${formatWeight(lastWeight)}` : ''}
                          {sug.action === 'increase' && sug.recommendedWeightKg !== null
                            ? ` · Subir a ${formatWeight(sug.recommendedWeightKg)}`
                            : ''}
                        </div>
                      </button>

                      <button
                        type="button"
                        className="btn btn-sm btn-glass"
                        title="Máquina ocupada: ver reemplazo o saltar"
                        onClick={() => setReplacementFor(ex)}
                      >
                        <RefreshCw size={14} /> Ocupada
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Otros ejercicios / Buscador */}
            <div className="stack-xs">
              <button
                type="button"
                className="btn btn-sm btn-glass btn-full"
                onClick={() => setShowAllExercises((v) => !v)}
              >
                <Search size={15} />
                {showAllExercises ? 'Ocultar buscador' : 'Elegir otro ejercicio del catálogo'}
              </button>

              {(showAllExercises || pendingRoutineExercises.length === 0) && (
                <div className="stack-xs">
                  <input
                    className="input"
                    placeholder="Buscar por nombre o músculo..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <div
                    className="stack-xs"
                    style={{ maxHeight: 240, overflowY: 'auto', paddingRight: 2 }}
                  >
                    {filteredCatalog.map((ex) => {
                      const done = completedExerciseIds.has(ex.id);
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          className="glass-soft row-between"
                          style={{ padding: '10px 12px', textAlign: 'left' }}
                          onClick={() => handlePickExercise(ex)}
                        >
                          <div>
                            <div className="font-bold text-sm">{ex.name}</div>
                            <div className="text-xs text-muted">
                              {MUSCLE_LABELS[ex.primaryMuscle]}
                            </div>
                          </div>
                          {done ? (
                            <span className="badge badge-success">Hecho</span>
                          ) : (
                            <span className="text-xs text-muted">Elegir</span>
                          )}
                        </button>
                      );
                    })}
                    {filteredCatalog.length === 0 && (
                      <div className="text-xs text-muted" style={{ padding: 10, textAlign: 'center' }}>
                        Sin coincidencias para “{searchQuery}”.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* AVISO DE CRITERIO */}
        {step === 'criteria_warning' && pendingExercise && (
          <div className="stack-sm">
            <div className="row-center" style={{ color: 'var(--warning)' }}>
              <AlertTriangle size={20} />
              <span className="font-bold">Aviso de criterio</span>
            </div>
            <p className="text-sm text-secondary" style={{ margin: 0 }}>
              {warningText}
            </p>
            <div className="grid-2">
              <button
                type="button"
                className="btn btn-glass"
                onClick={() => {
                  setPendingExercise(null);
                  setStep('pick_exercise');
                }}
              >
                Elegir otro
              </button>
              <button
                type="button"
                className="btn btn-warning"
                onClick={() => handlePickExercise(pendingExercise, true)}
              >
                Continuar igual
              </button>
            </div>
          </div>
        )}

        {/* PASO 2: ¿CÓMO LO HICISTE? */}
        {step === 'pick_mode' && pendingExercise && (
          <div className="stack-sm">
            <div className="row-between">
              <div>
                <div className="section-label">Paso 2 · {pendingExercise.name}</div>
                <div className="font-bold" style={{ fontSize: 17 }}>
                  ¿Cómo lo hacés?
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-glass"
                onClick={() => setStep('pick_exercise')}
              >
                Cambiar
              </button>
            </div>
            <div className="grid-2">
              <button
                type="button"
                className="btn btn-lg btn-primary"
                style={{ flexDirection: 'column', gap: 3, minHeight: 74 }}
                onClick={() => handleChooseMode('individual')}
              >
                <span>Individual</span>
                <span className="text-xs" style={{ opacity: 0.85, fontWeight: 500 }}>
                  Series seguidas
                </span>
              </button>
              <button
                type="button"
                className="btn btn-lg btn-glass"
                style={{ flexDirection: 'column', gap: 3, minHeight: 74 }}
                onClick={() => handleChooseMode('circuit')}
              >
                <span>En circuito</span>
                <span className="text-xs text-muted" style={{ fontWeight: 500 }}>
                  Alternar ejercicios
                </span>
              </button>
            </div>
          </div>
        )}

        {/* PASO 2B: CONFIGURAR CIRCUITO (CON BUSCADOR Y PRIORIDAD DEL DÍA) */}
        {step === 'pick_circuit' && pendingExercise && (
          <div className="stack-sm">
            <div className="row-between">
              <div>
                <div className="section-label">Armar circuito</div>
                <div className="font-bold">Elegí los ejercicios y las vueltas</div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-glass"
                onClick={() => setStep('pick_mode')}
              >
                Volver
              </button>
            </div>

            <div className="chip-row">
              {circuitSelection.map((id, idx) => (
                <span key={id} className="badge badge-info">
                  {idx + 1}. {exMap.get(id)?.name}
                </span>
              ))}
            </div>

            <input
              className="input"
              placeholder="Filtrar ejercicios para sumar al circuito..."
              value={circuitSearch}
              onChange={(e) => setCircuitSearch(e.target.value)}
            />

            <div className="stack-xs" style={{ maxHeight: 200, overflowY: 'auto' }}>
              {circuitCandidates.map((ex) => {
                const selected = circuitSelection.includes(ex.id);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    className="glass-soft row-between"
                    style={{
                      padding: '9px 11px',
                      textAlign: 'left',
                      borderColor: selected ? 'var(--accent-primary)' : undefined,
                      background: selected ? 'rgba(56, 189, 248, 0.14)' : undefined,
                    }}
                    onClick={() =>
                      setCircuitSelection((prev) =>
                        prev.includes(ex.id)
                          ? prev.filter((x) => x !== ex.id)
                          : [...prev, ex.id]
                      )
                    }
                  >
                    <div>
                      <div className="text-sm font-bold">{ex.name}</div>
                      <div className="text-xs text-muted">{MUSCLE_LABELS[ex.primaryMuscle]}</div>
                    </div>
                    {selected ? (
                      <Check size={16} color="var(--accent-primary)" />
                    ) : (
                      <Plus size={16} />
                    )}
                  </button>
                );
              })}
            </div>

            <div>
              <div className="text-xs text-muted" style={{ marginBottom: 6 }}>
                Cantidad de vueltas
              </div>
              <div className="grid-6">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`btn btn-solid ${circuitRounds === n ? 'btn-primary' : ''}`}
                    onClick={() => setCircuitRounds(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-lg btn-primary btn-full"
              disabled={circuitSelection.length < 2}
              onClick={startCircuitBlock}
            >
              Empezar circuito ({circuitSelection.length} ejercicios × {circuitRounds} vueltas)
            </button>
          </div>
        )}

        {/* PASO 3: ¿CUÁNTAS SERIES? */}
        {step === 'pick_sets' && pendingExercise && (
          <div className="stack-sm">
            <div className="row-between">
              <div>
                <div className="section-label">Paso 3 · {pendingExercise.name}</div>
                <div className="font-bold" style={{ fontSize: 17 }}>
                  ¿Cuántas series vas a hacer?
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-glass"
                onClick={() => setStep('pick_mode')}
              >
                Volver
              </button>
            </div>
            <div className="grid-6">
              {[1, 2, 3, 4, 5, 6].map((n) => {
                const isPlanned = (plannedByExerciseId.get(pendingExercise.id)?.sets ?? 4) === n;
                return (
                  <button
                    key={n}
                    type="button"
                    className={`btn ${isPlanned ? 'btn-primary' : 'btn-solid'}`}
                    style={{ minHeight: 56, fontSize: 19 }}
                    onClick={() => startIndividualBlock(n)}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
            <div className="text-xs text-muted">
              Resaltado según tu rutina ({plannedByExerciseId.get(pendingExercise.id)?.sets ?? 4}{' '}
              series).
            </div>
          </div>
        )}

        {/* PASO 4–6: CARGA DE SERIE CON NÚMEROS EN ALTO CONTRASTE */}
        {step === 'log_set' && activeDraft && currentExercise && (
          <div className="stack-md">
            {/* Cabecera del ejercicio + siempre visible: última vez y objetivo */}
            <div className="stack-xs">
              <div className="row-between">
                <div>
                  <div className="row-center">
                    <span className="badge badge-info">
                      {activeDraft.mode === 'circuit'
                        ? `Vuelta ${activeDraft.currentRound} de ${activeDraft.targetSets}`
                        : `Serie ${activeDraft.currentRound} de ${activeDraft.targetSets}`}
                    </span>
                    {activeDraft.setsLogged.length > 0 && (
                      <button
                        type="button"
                        className="badge badge-muted"
                        onClick={handleUndoLastSet}
                        title="Deshacer la última serie guardada"
                      >
                        <Undo2 size={11} /> Deshacer
                      </button>
                    )}
                  </div>
                  <div className="font-bold" style={{ fontSize: 18, marginTop: 4 }}>
                    {currentExercise.name}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-glass"
                  onClick={() => setReplacementFor(currentExercise)}
                >
                  <RefreshCw size={14} /> Cambiar
                </button>
              </div>

              <div className="glass-soft" style={{ padding: '9px 11px' }}>
                <div className="row-between text-xs" style={{ gap: 8 }}>
                  <span className="text-muted">Última vez:</span>
                  <span className="font-bold tabular" style={{ textAlign: 'right' }}>
                    {currentLastPerf
                      ? currentLastPerf.sets
                          .slice(0, 4)
                          .map((s) =>
                            currentExercise.measureType === 'time'
                              ? `${s.durationSec ?? '?'}s`
                              : `${s.reps ?? '?'}×${formatWeight(s.weightKg)}`
                          )
                          .join(' / ')
                      : 'Primera vez'}
                  </span>
                </div>
                <div className="row-between text-xs" style={{ marginTop: 4, gap: 8 }}>
                  <span className="text-muted">Objetivo hoy:</span>
                  <span
                    className="font-bold"
                    style={{ color: 'var(--accent-primary)', textAlign: 'right' }}
                  >
                    {currentSuggestion?.recommendedWeightKg !== null &&
                    currentSuggestion?.recommendedWeightKg !== undefined
                      ? `${formatWeight(currentSuggestion.recommendedWeightKg)} · `
                      : ''}
                    {currentPlanned?.targetTimeSec
                      ? `${currentPlanned.targetTimeSec} s`
                      : currentPlanned?.repMin
                        ? `${currentPlanned.repMin}–${currentPlanned.repMax} reps`
                        : currentSuggestion?.recommendedReps}
                  </span>
                </div>
              </div>
            </div>

            {/* Un toque para repetir la serie anterior */}
            {previousSetForCurrentExercise && (
              <button
                type="button"
                className="btn btn-sm btn-glass btn-full"
                onClick={handleCopyPreviousSet}
              >
                <Copy size={15} />
                Igual que la anterior (
                {currentExercise.measureType === 'time'
                  ? `${previousSetForCurrentExercise.durationSec ?? 30} s`
                  : `${formatWeight(previousSetForCurrentExercise.weightKg)} × ${previousSetForCurrentExercise.reps ?? 12}`}
                )
              </button>
            )}

            {/* PESO (FONDO SÓLIDO DE ALTO CONTRASTE + TOQUE DIRECTO OPCIONAL) */}
            <div className="stack-xs">
              <div className="row-between">
                <span className="section-label" style={{ margin: 0 }}>
                  Peso {currentExercise.equipment === 'mancuernas' ? '(por mano)' : ''}
                </span>
                {currentExercise.equipment === 'peso_corporal' ? (
                  <button
                    type="button"
                    className="text-xs"
                    style={{ color: 'var(--accent-primary)' }}
                    onClick={() => setWeightKg(0)}
                  >
                    Usar peso corporal (0 kg)
                  </button>
                ) : (
                  <span className="text-xs text-muted">Tocá el número para saltar</span>
                )}
              </div>

              <div className="weight-stepper-grid">
                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ padding: 0, fontSize: 13 }}
                  onClick={() => setWeightKg((w) => Math.max(0, Math.round((w - 5) * 2) / 2))}
                >
                  -5
                </button>
                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ padding: 0, fontSize: 13 }}
                  onClick={() =>
                    setWeightKg((w) => Math.max(0, Math.round((w - weightStepSmall) * 2) / 2))
                  }
                >
                  -{weightStepSmall}
                </button>

                {editingWeightDirect ? (
                  <div className="solid-metric-box" style={{ padding: '6px 8px' }}>
                    <input
                      autoFocus
                      inputMode="decimal"
                      className="input"
                      style={{
                        textAlign: 'center',
                        fontSize: 22,
                        fontWeight: 800,
                        padding: '4px 6px',
                      }}
                      value={weightDraftText}
                      onChange={(e) => setWeightDraftText(e.target.value)}
                      onBlur={commitDirectWeight}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitDirectWeight();
                      }}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    className="solid-metric-box"
                    onClick={() => {
                      setWeightDraftText(String(weightKg));
                      setEditingWeightDirect(true);
                    }}
                    title="Tocá para ingresar un peso directo"
                  >
                    <span className="solid-big-number">
                      {weightKg === 0
                        ? 'Corp.'
                        : Number.isInteger(weightKg)
                          ? weightKg
                          : weightKg.toFixed(1).replace('.', ',')}
                    </span>
                    <span className="solid-unit">{weightKg === 0 ? 'Sin lastre' : 'kg'}</span>
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ padding: 0, fontSize: 13 }}
                  onClick={() =>
                    setWeightKg((w) => Math.round((w + weightStepSmall) * 2) / 2)
                  }
                >
                  +{weightStepSmall}
                </button>
                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ padding: 0, fontSize: 13 }}
                  onClick={() => setWeightKg((w) => Math.round((w + 5) * 2) / 2)}
                >
                  +5
                </button>
              </div>
            </div>

            {/* REPETICIONES O TIEMPO (FONDO SÓLIDO DE ALTO CONTRASTE) */}
            <div className="stack-xs">
              <div className="section-label" style={{ margin: 0 }}>
                {currentExercise.measureType === 'time'
                  ? 'Tiempo (segundos)'
                  : currentExercise.measureType === 'reps_per_side'
                    ? 'Repeticiones (por lado)'
                    : 'Repeticiones'}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '64px 1fr 64px',
                  gap: 8,
                  alignItems: 'stretch',
                }}
              >
                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ fontSize: 22 }}
                  onClick={() =>
                    currentExercise.measureType === 'time'
                      ? setDurationSec((s) => Math.max(5, s - 5))
                      : setReps((r) => Math.max(1, r - 1))
                  }
                >
                  {currentExercise.measureType === 'time' ? '-5' : '−'}
                </button>
                <div className="solid-metric-box">
                  <span className="solid-big-number">
                    {currentExercise.measureType === 'time' ? durationSec : reps}
                  </span>
                  <span className="solid-unit">
                    {currentExercise.measureType === 'time'
                      ? 'segundos'
                      : currentExercise.measureType === 'reps_per_side'
                        ? 'reps / lado'
                        : 'reps'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ fontSize: 22 }}
                  onClick={() =>
                    currentExercise.measureType === 'time'
                      ? setDurationSec((s) => s + 5)
                      : setReps((r) => r + 1)
                  }
                >
                  {currentExercise.measureType === 'time' ? '+5' : '+'}
                </button>
              </div>

              <div className="chip-row" style={{ justifyContent: 'space-between' }}>
                {repPresets.map((val) => {
                  const isActive =
                    currentExercise.measureType === 'time' ? durationSec === val : reps === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      className={`chip ${isActive ? 'active' : ''}`}
                      style={{ flex: 1, justifyContent: 'center', minWidth: 44 }}
                      onClick={() =>
                        currentExercise.measureType === 'time' ? setDurationSec(val) : setReps(val)
                      }
                    >
                      {currentExercise.measureType === 'time' ? `${val}s` : val}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ¿CÓMO SALIÓ? (INTENSIDAD / RIR) */}
            <div className="stack-xs">
              <div className="section-label" style={{ margin: 0 }}>
                ¿Cómo salió? (repeticiones en reserva)
              </div>
              <div className="chip-row">
                {RIR_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`chip ${rir === opt.value ? 'active' : ''}`}
                    style={{ flex: '1 1 auto', justifyContent: 'center' }}
                    onClick={() => setRir(opt.value)}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* ¿QUÉ TE FRENÓ? (FATIGA OPCIONAL) */}
            <div className="stack-xs">
              <div className="section-label" style={{ margin: 0 }}>
                ¿Qué te frenó? (opcional)
              </div>
              <div className="chip-row">
                {FATIGUE_OPTIONS.map((opt) => {
                  const active = fatigue === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`chip ${
                        active ? (opt.isWarning ? 'tone-danger' : 'active') : ''
                      }`}
                      onClick={() => setFatigue(opt.value)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nota rápida opcional */}
            {showNoteInput ? (
              <input
                className="input"
                placeholder="Nota breve (ej. subí el asiento, buen descanso...)"
                value={setNote}
                onChange={(e) => setSetNote(e.target.value)}
              />
            ) : (
              <button
                type="button"
                className="text-xs text-muted"
                style={{ alignSelf: 'flex-start', textDecoration: 'underline' }}
                onClick={() => setShowNoteInput(true)}
              >
                + Agregar nota a esta serie
              </button>
            )}

            {/* Opciones rápidas para guardar "A confirmar" sin borrar lo que ya cargaste */}
            {showConfirmOptions && (
              <div
                className="glass-soft stack-xs"
                style={{
                  padding: '10px 12px',
                  borderColor: 'var(--warning-border)',
                  background: 'var(--warning-bg)',
                }}
              >
                <div className="text-xs font-bold" style={{ color: 'var(--warning)' }}>
                  ¿Qué queda a confirmar en esta serie?
                </div>
                <div className="grid-3">
                  <button
                    type="button"
                    className="btn btn-sm btn-solid"
                    onClick={() => handleSaveSet('missing_reps')}
                  >
                    Sin reps
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-solid"
                    onClick={() => handleSaveSet('missing_weight')}
                  >
                    Sin peso
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-solid"
                    onClick={() => handleSaveSet('check_both')}
                  >
                    Revisar todo
                  </button>
                </div>
              </div>
            )}

            {/* ACCIONES DE GUARDADO */}
            <div className="stack-xs">
              <button
                type="button"
                className="btn btn-lg btn-primary btn-full"
                onClick={() => handleSaveSet('none')}
              >
                <CheckCircle2 size={20} />
                Guardar serie {activeDraft.currentRound} de {activeDraft.targetSets}
              </button>

              <div className="grid-3">
                <button
                  type="button"
                  className={`btn btn-sm ${showConfirmOptions ? 'btn-warning' : 'btn-glass'}`}
                  onClick={() => setShowConfirmOptions((v) => !v)}
                >
                  A confirmar
                </button>
                <button type="button" className="btn btn-sm btn-glass" onClick={handleAddExtraSet}>
                  +1 serie
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-glass"
                  onClick={handleFinishBlockEarly}
                >
                  Cerrar bloq.
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SHEET: MÁQUINA OCUPADA / REEMPLAZOS */}
      <BottomSheet
        open={Boolean(replacementFor)}
        title={replacementFor ? `Ocupada: ${replacementFor.name}` : 'Reemplazos'}
        onClose={() => setReplacementFor(null)}
      >
        {replacementFor && (
          <div className="stack-md">
            <p className="text-sm text-secondary" style={{ margin: 0 }}>
              Elegí un reemplazo equivalente para{' '}
              <strong>{MUSCLE_LABELS[replacementFor.primaryMuscle]}</strong> o saltalo para hacerlo
              después.
            </p>

            <div className="stack-xs">
              <div className="section-label">Reemplazos sugeridos</div>
              {replacementFor.replacementIds
                .map((id) => exMap.get(id))
                .filter((e): e is Exercise => Boolean(e))
                .map((alt) => (
                  <button
                    key={alt.id}
                    type="button"
                    className="glass-soft row-between"
                    style={{ padding: '12px 14px', textAlign: 'left' }}
                    onClick={() => {
                      if (activeDraft && activeSession) {
                        if (activeDraft.setsLogged.length === 0) {
                          store.removeBlockFromSession(activeSession.id, activeDraft.blockId);
                        } else {
                          store.completeBlock(activeSession.id, activeDraft.blockId);
                        }
                        setActiveDraft(null);
                      }
                      handlePickExercise(alt);
                    }}
                  >
                    <div>
                      <div className="font-bold">{alt.name}</div>
                      <div className="text-xs text-muted">
                        {MUSCLE_LABELS[alt.primaryMuscle]} · mismo estímulo
                      </div>
                    </div>
                    <span className="badge badge-info">Usar</span>
                  </button>
                ))}
            </div>

            <button
              type="button"
              className="btn btn-glass btn-full"
              onClick={() => handleSkipMachine(replacementFor.id)}
            >
              <SkipForward size={17} /> Saltar y volver después
            </button>
          </div>
        )}
      </BottomSheet>

      {/* SHEET: ¿QUÉ ME FALTA? */}
      <BottomSheet
        open={showPendingSheet}
        title="¿Qué me falta hoy?"
        onClose={() => setShowPendingSheet(false)}
      >
        <div className="stack-md">
          <div>
            <div className="section-label">Pendientes del día ({pendingRoutineExercises.length})</div>
            {pendingRoutineExercises.length === 0 ? (
              <div className="glass-soft" style={{ padding: 14 }}>
                <div className="row-center" style={{ color: 'var(--success)' }}>
                  <Sparkles size={18} />
                  <span className="font-bold">Completaste todo lo planificado para hoy.</span>
                </div>
              </div>
            ) : (
              <div className="stack-xs">
                {pendingRoutineExercises.map((p) => {
                  const ex = exMap.get(p.exerciseId);
                  if (!ex) return null;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="glass-soft row-between"
                      style={{ padding: '11px 13px', textAlign: 'left' }}
                      onClick={() => handlePickExercise(ex)}
                    >
                      <div>
                        <div className="font-bold text-sm">{ex.name}</div>
                        <div className="text-xs text-muted">
                          {p.sets}×
                          {p.targetTimeSec
                            ? `${p.targetTimeSec}s`
                            : `${p.repMin ?? 8}–${p.repMax ?? 12}`}
                        </div>
                      </div>
                      <span className="badge badge-info">Empezar</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="section-label">Hecho (en orden real)</div>
            {nonEmptyBlocks.length === 0 ? (
              <p className="text-xs text-muted">Todavía no cargaste series en esta sesión.</p>
            ) : (
              <div className="stack-xs">
                {nonEmptyBlocks.map((b, i) => (
                  <div key={b.id} className="glass-soft" style={{ padding: '10px 12px' }}>
                    <div className="row-between">
                      <span className="font-bold text-sm">
                        {i + 1}. {b.exerciseIds.map((id) => exMap.get(id)?.name).join(' + ')}
                      </span>
                      <span className="badge badge-success">{b.sets.length} series</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </BottomSheet>

      {/* SHEET: DAME EL RESUMEN */}
      <BottomSheet
        open={showSummarySheet}
        title="Resumen de la sesión"
        onClose={() => setShowSummarySheet(false)}
      >
        <div className="stack-md">
          <div className="grid-3">
            <div className="solid-metric-box">
              <span className="font-bold" style={{ fontSize: 22 }}>
                {totalSessionSets}
              </span>
              <span className="solid-unit">Series</span>
            </div>
            <div className="solid-metric-box">
              <span className="font-bold" style={{ fontSize: 22 }}>
                {Math.max(1, Math.round(elapsedSec / 60))}m
              </span>
              <span className="solid-unit">Tiempo</span>
            </div>
            <div className="solid-metric-box">
              <span className="font-bold" style={{ fontSize: 22 }}>
                {nonEmptyBlocks.length}
              </span>
              <span className="solid-unit">Bloques</span>
            </div>
          </div>

          <div>
            <div className="section-label">Series por músculo hoy</div>
            <div className="stack-xs">
              {(Object.entries(sessionMuscleCounts) as [MuscleGroup, number][])
                .filter(([, count]) => count > 0)
                .sort((a, b) => b[1] - a[1])
                .map(([muscle, count]) => (
                  <div
                    key={muscle}
                    className="row-between glass-soft"
                    style={{ padding: '8px 12px' }}
                  >
                    <span className="font-bold text-sm">{MUSCLE_LABELS[muscle]}</span>
                    <span className="solid-metric-pill">{count} series</span>
                  </div>
                ))}
              {totalSessionSets === 0 && (
                <p className="text-xs text-muted">Cargá tu primera serie para ver el desglose.</p>
              )}
            </div>
          </div>

          {totalSessionSets > 0 && (
            <div>
              <div className="section-label">Pesos recomendados para la próxima</div>
              <div className="stack-xs">
                {Array.from(completedExerciseIds).map((exId) => {
                  const ex = exMap.get(exId);
                  if (!ex) return null;
                  const sug = computeExerciseSuggestion(ex, state.sessions);
                  return (
                    <div key={exId} className="glass-soft" style={{ padding: '9px 12px' }}>
                      <div className="row-between">
                        <span className="font-bold text-sm">{ex.name}</span>
                        <span
                          className={`badge ${
                            sug.action === 'increase' ? 'badge-success' : 'badge-info'
                          }`}
                        >
                          {sug.recommendedWeightKg !== null
                            ? formatWeight(sug.recommendedWeightKg)
                            : sug.recommendedReps}
                        </span>
                      </div>
                      <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                        {sug.reason}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* SHEET: TERMINAR SESIÓN (CHEQUEO POST-SESIÓN) */}
      <BottomSheet
        open={showFinishSheet}
        title="Cerrar sesión"
        onClose={() => setShowFinishSheet(false)}
      >
        <div className="stack-md">
          <div className="glass-soft row-between" style={{ padding: '10px 13px' }}>
            <div className="row-center">
              <Clock size={16} color="var(--accent-primary)" />
              <span className="text-sm">
                Duración automática: <strong>{Math.max(1, Math.round(elapsedSec / 60))} min</strong>
              </span>
            </div>
            <span className="badge badge-info">{totalSessionSets} series</span>
          </div>

          <div className="stack-xs">
            <div className="row-between">
              <span className="section-label" style={{ margin: 0 }}>
                <Flame size={12} style={{ verticalAlign: 'middle' }} /> Agotamiento (1 a 10)
              </span>
              <span className="solid-metric-pill">{exhaustion}/10</span>
            </div>
            <div className="grid-6" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`btn btn-sm ${exhaustion === n ? 'btn-primary' : 'btn-solid'}`}
                  onClick={() => setExhaustion(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="stack-xs">
            <div className="row-between">
              <span className="section-label" style={{ margin: 0 }}>
                Cómo dormiste (1 a 10)
              </span>
              <span className="solid-metric-pill">{sleepQuality}/10</span>
            </div>
            <div className="grid-6" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`btn btn-sm ${sleepQuality === n ? 'btn-primary' : 'btn-solid'}`}
                  onClick={() => setSleepQuality(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="stack-xs">
            <div className="section-label" style={{ margin: 0 }}>
              ¿Comiste antes?
            </div>
            <div className="grid-2">
              <button
                type="button"
                className={`btn btn-sm ${finishAteBefore ? 'btn-primary' : 'btn-glass'}`}
                onClick={() => setFinishAteBefore(true)}
              >
                Sí, comí antes
              </button>
              <button
                type="button"
                className={`btn btn-sm ${!finishAteBefore ? 'btn-primary' : 'btn-glass'}`}
                onClick={() => setFinishAteBefore(false)}
              >
                No (ayunas)
              </button>
            </div>
          </div>

          <div className="stack-xs">
            <div className="section-label" style={{ margin: 0 }}>
              Whey protein
            </div>
            <div className="grid-4">
              {(['antes', 'despues', 'ambos', 'no'] as WheyTiming[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  className={`btn btn-sm ${finishWhey === w ? 'btn-primary' : 'btn-glass'}`}
                  onClick={() => setFinishWhey(w)}
                >
                  {w === 'antes'
                    ? 'Antes'
                    : w === 'despues'
                      ? 'Después'
                      : w === 'ambos'
                        ? 'Ambos'
                        : 'No'}
                </button>
              ))}
            </div>
          </div>

          <textarea
            className="textarea"
            placeholder="Notas de la sesión (opcional)..."
            value={finishNotes}
            onChange={(e) => setFinishNotes(e.target.value)}
          />

          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            onClick={handleConfirmFinishSession}
          >
            <Dumbbell size={18} /> Guardar y cerrar sesión
          </button>

          {totalSessionSets === 0 && (
            <button
              type="button"
              className="btn btn-sm btn-danger btn-full"
              onClick={() => {
                savePersistedDraft(null);
                store.discardActiveSession(activeSession.id);
                setShowFinishSheet(false);
              }}
            >
              <Trash2 size={15} /> Descartar sesión vacía
            </button>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
