import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  Dumbbell,
  FileBarChart2,
  Flame,
  Lightbulb,
  ListChecks,
  LogIn,
  Play,
  PlayCircle,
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
import { SetEditor } from '../components/SetEditor';
import { TechniqueSheet, hasTechnique, techniqueLabel } from '../components/TechniquePanel';
import { useRestTimer } from '../hooks/useRestTimer';
import { useWakeLock } from '../hooks/useWakeLock';
import { APP_COPY, detectLanguage } from '../i18n/appCopy';
import type { GymStore } from '../store/useGymStore';
import { searchExercises } from '../data/exerciseSearch';
import { pickNextTip, tipText, type Tip } from '../data/tips';
import { firstPendingStep, isProfileIncomplete, pendingSteps } from '../onboarding/plan';
import { pickNextRoutineDay } from '../voice/coachContext';
import type {
  AppLanguage,
  OnboardingStepId,
  BlockMode,
  Enjoyment,
  Exercise,
  FatigueType,
  LoggedSet,
  MuscleGroup,
  PlannedExercise,
  RirOption,
  RoutineDay,
  Session,
  SessionBlock,
  SplitGroup,
  WheyTiming,
} from '../types/gym';
import {
  FATIGUE_OPTIONS,
  RIR_OPTIONS,
  computeExerciseRecords,
  computeExerciseSuggestion,
  estimate1RM,
  formatDateShort,
  formatNumber,
  formatSeconds,
  formatTimeHM,
  formatWeight,
  getExerciseCriteriaWarning,
  getLastExercisePerformance,
  getSessionAverageEffort,
  getSessionSetsByMuscle,
  getTodayISO,
  uid,
} from '../utils/calculations';

interface HoyScreenProps {
  store: GymStore;
  preselectedDayId?: string | null;
  onClearPreselectedDay?: () => void;
  language?: AppLanguage;
  /** Reabre el onboarding pendiente ("Completá tu perfil"). */
  onResumeOnboarding?: (from?: OnboardingStepId) => void;
  /** Solo sin cuenta: lleva al login (ahí se guarda en la nube y se habilita el coach de voz). */
  onRequestSignIn?: () => void;
}

/** Todas las series de la sesión juntas por ejercicio, en el orden en que apareció cada uno. */
function groupSetsByExercise(session: Session, exMap: Map<string, Exercise>) {
  const rows = new Map<string, { id: string; name: string; isTime: boolean; sets: LoggedSet[] }>();
  for (const set of session.blocks.flatMap((b) => b.sets)) {
    const ex = exMap.get(set.exerciseId);
    const row = rows.get(set.exerciseId) ?? {
      id: set.exerciseId,
      name: ex?.name ?? set.exerciseId,
      isTime: ex?.measureType === 'time',
      sets: [],
    };
    row.sets.push(set);
    rows.set(set.exerciseId, row);
  }
  return [...rows.values()];
}

/** Peso escrito a mano, con coma o punto. null si está vacío o no es un peso posible. */
function parseWeightText(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'));
  if (text.trim() === '' || !Number.isFinite(n) || n < 0 || n > 600) return null;
  return Math.round(n * 4) / 4;
}

/** Objetivo planificado de una serie: segundos con unidad, o repeticiones sin unidad. */
function planTarget(p: PlannedExercise, ex: Exercise): string {
  if (ex.measureType === 'time') return `${p.targetTimeSec ?? ex.defaultTimeSec ?? 30} s`;
  if (p.repMin && p.repMax && p.repMin !== p.repMax) return `${p.repMin}–${p.repMax}`;
  return String(p.repMax ?? p.repMin ?? ex.defaultRepMax ?? 10);
}

/** Series iguales en una sola frase: "4 series · 12×25 kg". Si cambian, una por una. */
function summarizeSets(parts: string[], label: (n: number) => string): string {
  return parts.length > 1 && parts.every((p) => p === parts[0])
    ? `${label(parts.length)} · ${parts[0]}`
    : parts.slice(0, 4).join(' / ');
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

/** Lo que está puesto en el formulario de la serie, todavía sin guardar. */
interface SetForm {
  weightKg: number;
  reps: number;
  durationSec: number;
  rir: RirOption;
  fatigue: FatigueType;
  note: string;
}

interface PersistedDraftState {
  sessionId: string;
  activeDraft: ActiveBlockDraft | null;
  skippedIds: string[];
  pendingRating?: PendingRating | null;
  form?: SetForm;
}

interface PendingRating {
  blockId: string;
  label: string;
  /** Series planeadas del bloque: hacen falta para retomarlo si se deshace la última. */
  targetSets?: number;
}

const DRAFT_STORAGE_KEY = 'gymcito_active_draft_v1';

/**
 * Sin actividad por este tiempo, la sesión quedó olvidada: al cerrarla termina con su última serie
 * (mismo margen que `FORGOTTEN_MS` en calculations.ts).
 */
const STALE_SESSION_MS = 3 * 3600 * 1000;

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

export function HoyScreen({
  store,
  preselectedDayId,
  onClearPreselectedDay,
  language,
  onResumeOnboarding,
  onRequestSignIn,
}: HoyScreenProps) {
  const { state, activeRoutine, activeSession } = store;
  // Consejo elegido al terminar la última sesión (se ve en la pantalla de inicio hasta cerrarlo).
  const [finishedTip, setFinishedTip] = useState<Tip | null>(null);
  const lang = language ?? detectLanguage(state.profile.language);
  const t = APP_COPY[lang];
  const h = t.hoy;
  const fw = (w: number | null) => formatWeight(w, lang);
  /** Número como se escribe en cada idioma, sin redondear: 21,25 en español. */
  const localNumber = (n: number) => (lang === 'es' ? String(n).replace('.', ',') : String(n));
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
    return pickNextRoutineDay(activeRoutine, state.sessions) ?? null;
  }, [activeRoutine, state.sessions, preselectedDayId]);

  // Mientras no elijas otro, el día marcado es siempre el que toca.
  const [pickedDayId, setPickedDayId] = useState<string | null>(null);
  const selectedDayId =
    pickedDayId !== null &&
    (pickedDayId === 'libre' || activeRoutine?.days.some((d) => d.id === pickedDayId))
      ? pickedDayId
      : recommendedDay?.id ?? 'libre';
  const [freeSplit, setFreeSplit] = useState<SplitGroup>('upper');
  const [preAteBefore, setPreAteBefore] = useState<boolean>(true);
  const [preWheyBefore, setPreWheyBefore] = useState<boolean>(false);

  useEffect(() => {
    if (preselectedDayId) {
      setPickedDayId(preselectedDayId);
      onClearPreselectedDay?.();
    }
  }, [preselectedDayId, onClearPreselectedDay]);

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
    restored?.activeDraft ? 'log_set' : restored?.pendingRating ? 'rate_effort' : 'pick_exercise'
  );
  const [techniqueEx, setTechniqueEx] = useState<Exercise | null>(null);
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
  const savedForm = restored?.form;
  const [weightKg, setWeightKg] = useState<number>(() => savedForm?.weightKg ?? 20);
  const [editingWeightDirect, setEditingWeightDirect] = useState(false);
  const [weightDraftText, setWeightDraftText] = useState('');
  const [reps, setReps] = useState<number>(() => savedForm?.reps ?? 12);
  const [durationSec, setDurationSec] = useState<number>(() => savedForm?.durationSec ?? 30);
  const [rir, setRir] = useState<RirOption>(() => savedForm?.rir ?? '2');
  const [fatigue, setFatigue] = useState<FatigueType>(() => savedForm?.fatigue ?? 'none');
  const [setNote, setSetNote] = useState<string>(() => savedForm?.note ?? '');
  const [showNoteInput, setShowNoteInput] = useState(() => Boolean(savedForm?.note));
  const [showConfirmOptions, setShowConfirmOptions] = useState(false);
  const [showMore, setShowMore] = useState(false);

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
  const [pendingRating, setPendingRating] = useState<PendingRating | null>(
    () => restored?.pendingRating ?? null
  );
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [ratingEffort, setRatingEffort] = useState<number | null>(null);
  const [ratingEnjoyment, setRatingEnjoyment] = useState<Enjoyment | null>(null);
  const [sleepQuality, setSleepQuality] = useState<number>(7);
  const [finishAteBefore, setFinishAteBefore] = useState<boolean>(true);
  const [finishWhey, setFinishWhey] = useState<WheyTiming>('despues');
  const [finishNotes, setFinishNotes] = useState<string>('');

  const lastSaveRef = useRef(0);
  // En un teléfono lento el segundo toque llega cuando la pantalla termina de actualizarse: el
  // margen contra el doble toque se cuenta desde ahí.
  const loggedCount = activeDraft?.setsLogged.length ?? 0;
  useEffect(() => {
    if (lastSaveRef.current > 0) lastSaveRef.current = Date.now();
  }, [loggedCount]);

  // PR Toast
  const [prToast, setPrToast] = useState<string | null>(null);

  useEffect(() => {
    if (!prToast) return;
    const t = window.setTimeout(() => setPrToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [prToast]);

  // Persist active draft across tab navigation / reload
  useEffect(() => {
    // Otra pestaña abierta atrás recibe la misma sesión: no pisa el ejercicio a medias de esta.
    if (document.visibilityState === 'hidden') return;
    if (!activeSession) {
      savePersistedDraft(null);
      return;
    }
    savePersistedDraft({
      sessionId: activeSession.id,
      activeDraft,
      skippedIds,
      pendingRating,
      form: activeDraft ? { weightKg, reps, durationSec, rir, fatigue, note: setNote } : undefined,
    });
  }, [
    activeSession,
    activeDraft,
    skippedIds,
    pendingRating,
    weightKg,
    reps,
    durationSec,
    rir,
    fatigue,
    setNote,
  ]);

  // Sync on session switch/close
  const hadSessionRef = useRef(false);
  useEffect(() => {
    if (!activeSession) {
      if (hadSessionRef.current) {
        // Terminó (a mano o por voz): la próxima arranca limpia, con el día que sigue.
        hadSessionRef.current = false;
        setPickedDayId(null);
        setShowFinishSheet(false);
        setShowPendingSheet(false);
        setShowSummarySheet(false);
        setReplacementFor(null);
        setEditingSetId(null);
        setTechniqueEx(null);
        setSearchQuery('');
        setShowAllExercises(false);
        setExhaustion(7);
        setSleepQuality(7);
        setFinishNotes('');
      }
      setStep('pick_exercise');
      setPendingExercise(null);
      setActiveDraft(null);
      setPendingRating(null);
      setSkippedIds([]);
      setShowConfirmOptions(false);
      restTimer.stop();
      return;
    }

    hadSessionRef.current = true;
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
        // Al recargar o volver de otra pestaña se conserva lo que ya habías puesto.
        if (ex && !restored?.form) {
          const prevSet = [...saved.activeDraft.setsLogged]
            .reverse()
            .find((s) => s.exerciseId === ex.id);
          preloadSetDefaults(ex, prevSet);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession?.id]);

  // Lo previo también se puede cambiar por voz durante la sesión.
  useEffect(() => {
    if (!activeSession) return;
    setFinishAteBefore(activeSession.ateBefore ?? true);
    setFinishWhey(activeSession.wheyTiming ?? 'despues');
  }, [activeSession?.id, activeSession?.ateBefore, activeSession?.wheyTiming]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al cambiar de paso, el panel vuelve arriba: lo que hay que tocar siempre queda a la vista.
  useEffect(() => {
    if (activeSession) window.scrollTo({ top: 0 });
  }, [activeSession?.id, step]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const filteredCatalog = useMemo(
    () =>
      searchExercises(
        [...state.exercises].sort(
          (a, b) => (exerciseUsageCount.get(b.id) ?? 0) - (exerciseUsageCount.get(a.id) ?? 0)
        ),
        searchQuery
      ),
    [state.exercises, searchQuery, exerciseUsageCount]
  );

  // Circuit candidate list: today's exercises first, then searchable full catalog
  const circuitCandidates = useMemo(() => {
    const todayIds = new Set(activeRoutineDay?.exercises.map((e) => e.exerciseId) ?? []);
    const candidates = state.exercises
      .filter((e) => e.id !== pendingExercise?.id)
      .sort((a, b) => {
        const aToday = todayIds.has(a.id) ? 1 : 0;
        const bToday = todayIds.has(b.id) ? 1 : 0;
        if (aToday !== bToday) return bToday - aToday;
        return (exerciseUsageCount.get(b.id) ?? 0) - (exerciseUsageCount.get(a.id) ?? 0);
      });
    return searchExercises(candidates, circuitSearch);
  }, [state.exercises, pendingExercise, circuitSearch, activeRoutineDay, exerciseUsageCount]);

  // Sugerencia y último peso de cada pendiente: la pantalla se actualiza cada segundo, esto no.
  const pendingInfo = useMemo(
    () =>
      new Map(
        (step === 'pick_exercise' ? pendingRoutineExercises : []).flatMap((p) => {
          const ex = exMap.get(p.exerciseId);
          if (!ex) return [];
          const last = getLastExercisePerformance(ex.id, state.sessions, activeSession?.id);
          const info = {
            suggestion: computeExerciseSuggestion(ex, state.sessions, activeSession?.id, lang),
            lastWeight: last?.sets.reduce((m, s) => Math.max(m, s.weightKg ?? 0), 0) || null,
          };
          return [[ex.id, info] as const];
        })
      ),
    [step, pendingRoutineExercises, exMap, state.sessions, activeSession?.id, lang]
  );

  // Preload defaults for an exercise whenever starting a set
  const preloadSetDefaults = (exercise: Exercise, prevSetInBlock?: LoggedSet) => {
    setEditingWeightDirect(false);
    setShowConfirmOptions(false);

    // De la serie anterior se copia lo que tenga; lo que quedó sin anotar sale del historial.
    const last = getLastExercisePerformance(exercise.id, state.sessions, activeSession?.id);
    const suggestion = computeExerciseSuggestion(exercise, state.sessions, activeSession?.id, lang);
    const planned = plannedByExerciseId.get(exercise.id);

    if (prevSetInBlock && prevSetInBlock.weightKg !== null) {
      setWeightKg(prevSetInBlock.weightKg);
    } else if (suggestion.recommendedWeightKg !== null) {
      setWeightKg(suggestion.recommendedWeightKg);
    } else if (last && last.sets.length > 0) {
      const lastW = [...last.sets].reverse().find((s) => s.weightKg !== null)?.weightKg;
      setWeightKg(lastW ?? (exercise.equipment === 'peso_corporal' ? 0 : 20));
    } else {
      setWeightKg(exercise.equipment === 'peso_corporal' ? 0 : 20);
    }

    if (exercise.measureType === 'time') {
      const lastSec = last?.sets.find((s) => s.durationSec)?.durationSec;
      setDurationSec(
        prevSetInBlock?.durationSec ??
          planned?.targetTimeSec ??
          lastSec ??
          exercise.defaultTimeSec ??
          30
      );
    } else {
      const lastRep = last?.sets.find((s) => s.reps)?.reps;
      setReps(
        prevSetInBlock?.reps ?? planned?.repMax ?? lastRep ?? exercise.defaultRepMax ?? 12
      );
    }

    setRir(prevSetInBlock?.rir ?? '2');
    setFatigue('none');
    setSetNote('');
    setShowNoteInput(false);
  };

  // Start workout handler
  const handleStartWorkout = () => {
    if (selectedDayId === 'libre') {
      const freeName = h.freeSessionName(t.split[freeSplit]);
      store.startSession({
        routineDayName: freeName,
        splitGroup: freeSplit,
        ateBefore: preAteBefore,
        wheyTiming: preWheyBefore ? 'antes' : null,
        intro: { text: h.introText(freeName), detail: h.introDetail },
      });
      return;
    }

    const day = activeRoutine?.days.find((d) => d.id === selectedDayId);
    const dayName = day?.name ?? h.defaultDayName;
    store.startSession({
      routineId: activeRoutine?.id,
      routineDayId: day?.id,
      routineDayName: dayName,
      splitGroup: day?.splitGroup ?? 'full',
      ateBefore: preAteBefore,
      wheyTiming: preWheyBefore ? 'antes' : null,
      intro: { text: h.introText(dayName), detail: h.introDetail },
    });
  };

  // Pick exercise -> check criteria warning -> pick mode
  const handlePickExercise = (exercise: Exercise, skipWarning = false) => {
    if (!activeSession) return;
    // Lo que estaba a medias se cierra con lo que tenga, para que no quede colgado.
    if (activeDraft) {
      if (activeDraft.setsLogged.length === 0) {
        store.removeBlockFromSession(activeSession.id, activeDraft.blockId);
      } else {
        store.completeBlock(activeSession.id, activeDraft.blockId);
      }
      setActiveDraft(null);
    }
    if (pendingRating) handleSubmitRating();
    setPendingExercise(exercise);
    setReplacementFor(null);
    setShowPendingSheet(false);
    setCircuitSearch('');

    if (!skipWarning) {
      const warning = getExerciseCriteriaWarning(
        exercise,
        activeSession,
        state.exercises,
        state.profile.preferSplitUpperLower,
        lang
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
      text: h.chatIndividual(pendingExercise.name, numSets),
    });
    const suggestion = computeExerciseSuggestion(
      pendingExercise,
      state.sessions,
      activeSession.id,
      lang
    );
    store.appendChatMessage(activeSession.id, {
      sender: 'app',
      text: h.chatLetsGo(pendingExercise.name),
      detail: h.chatTarget(
        `${
          suggestion.recommendedWeightKg !== null ? `${fw(suggestion.recommendedWeightKg)} · ` : ''
        }${suggestion.recommendedReps}`
      ),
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
    setSearchQuery('');
    setShowAllExercises(false);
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
      text: h.chatCircuit(circuitRounds, names),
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
    setSearchQuery('');
    setShowAllExercises(false);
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

  const currentLastPerf = useMemo(
    () =>
      currentExercise
        ? getLastExercisePerformance(currentExercise.id, state.sessions, activeSession?.id)
        : null,
    [currentExercise, state.sessions, activeSession?.id]
  );
  const currentSuggestion = useMemo(
    () =>
      currentExercise
        ? computeExerciseSuggestion(currentExercise, state.sessions, activeSession?.id, lang)
        : null,
    [currentExercise, state.sessions, activeSession?.id, lang]
  );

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
      const nextSug = computeExerciseSuggestion(ex, tempSessions, undefined, lang);
      const weightsSummary = exSets
        .map((s) =>
          ex.measureType === 'time'
            ? `${s.durationSec ?? '?'}s${s.toConfirm ? '*' : ''}`
            : `${s.reps ?? '?'}×${fw(s.weightKg)}${s.toConfirm ? '*' : ''}`
        )
        .join(' · ');

      lines.push(
        h.chatBlockLine(
          ex.name,
          exSets.length,
          weightsSummary,
          `${
            nextSug.recommendedWeightKg !== null ? `${fw(nextSug.recommendedWeightKg)} · ` : ''
          }${nextSug.recommendedReps}`
        )
      );
    }

    const hasPain = finalSets.some((s) => s.fatigue === 'pain');
    store.appendChatMessage(activeSession.id, {
      sender: 'app',
      text: h.chatBlockDone,
      detail: lines.join('\n'),
      badge: hasPain ? h.painLogged : h.readyNext,
      badgeTone: hasPain ? 'danger' : 'success',
    });

    setActiveDraft(null);
    setPendingExercise(null);
    setShowConfirmOptions(false);
    setPendingRating({
      blockId: draft.blockId,
      targetSets: draft.targetSets,
      label: draft.exerciseIds
        .map((id) => exMap.get(id)?.name)
        .filter(Boolean)
        .join(' + '),
    });
    setRatingEffort(null);
    setRatingEnjoyment(null);
    setStep('rate_effort');
  };

  // Lo que se calificó por voz (o al corregir una serie) también cuenta como respuesta.
  const ratedBlock = pendingRating
    ? activeSession?.blocks.find((b) => b.id === pendingRating.blockId)
    : undefined;
  const effortValue = ratingEffort ?? ratedBlock?.effort ?? null;
  const enjoymentValue = ratingEnjoyment ?? ratedBlock?.enjoyment ?? null;

  // Si se borraron todas las series del ejercicio (a mano o por voz) no queda nada que calificar.
  useEffect(() => {
    if (!activeSession || !pendingRating) return;
    if (ratedBlock && ratedBlock.sets.length > 0) return;
    setPendingRating(null);
    setStep((prev) => (prev === 'rate_effort' ? 'pick_exercise' : prev));
  }, [activeSession, pendingRating, ratedBlock]);

  const handleSubmitRating = (skip = false) => {
    if (activeSession && pendingRating && !skip && (ratingEffort !== null || ratingEnjoyment)) {
      store.rateBlock(activeSession.id, pendingRating.blockId, {
        effort: effortValue,
        enjoyment: enjoymentValue,
      });
      const enjoymentText = enjoymentValue ? t.enjoyment[enjoymentValue].toLowerCase() : null;
      store.appendChatMessage(activeSession.id, {
        sender: 'user',
        text: [
          effortValue !== null
            ? h.ratingChat(effortValue, t.effort[effortValue].toLowerCase())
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

  /** Peso que se está escribiendo a mano, si es válido. */
  const typedWeight = editingWeightDirect ? parseWeightText(weightDraftText) : null;

  const stepWeight = (delta: number) => {
    setWeightKg((w) =>
      Math.min(600, Math.max(0, Math.round(((typedWeight ?? w) + delta) * 4) / 4))
    );
    setEditingWeightDirect(false);
  };

  const handleSaveSet = (confirmMode: 'none' | 'missing_reps' | 'missing_weight' | 'check_both' = 'none') => {
    if (!activeSession || !activeDraft || !currentExercise) return;
    // Un doble toque sin querer no carga dos series.
    if (Date.now() - lastSaveRef.current < 700) return;
    lastSaveRef.current = Date.now();

    const asIncomplete = confirmMode !== 'none';
    const existingForEx = activeDraft.setsLogged.filter(
      (s) => s.exerciseId === currentExercise.id
    ).length;
    const setNumber = existingForEx + 1;

    const priorRecords = computeExerciseRecords(state.sessions);
    const prevRec = priorRecords[currentExercise.id];

    // En iPhone tocar Guardar no cierra el campo: vale lo que está escrito.
    const savedWeight = confirmMode === 'missing_weight' ? null : typedWeight ?? weightKg;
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
        ? h.reasonMissingReps
        : confirmMode === 'missing_weight'
          ? h.reasonMissingWeight
          : confirmMode === 'check_both'
            ? h.reasonCheckBoth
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
          prMessage = h.prWeight(currentExercise.name, fw(savedWeight), savedReps);
        } else if (est > prevRec.best1RM + 0.4) {
          prMessage = h.pr1rm(currentExercise.name, est);
        }
      }
    }

    const nextSetsLogged = [...activeDraft.setsLogged, newSet];
    const isLastExInRound = activeDraft.currentExerciseIdx >= activeDraft.exerciseIds.length - 1;
    const isLastRound = activeDraft.currentRound >= activeDraft.targetSets;
    const isBlockDone = isLastExInRound && isLastRound;

    store.appendSetToBlock(activeSession.id, activeDraft.blockId, newSet, isBlockDone);

    const rirLabel = t.rir[rir].label;
    const fatLabel = t.fatigue[fatigue];
    const metricText =
      currentExercise.measureType === 'time'
        ? `${savedTime ?? '?'} s${savedWeight ? ` · ${fw(savedWeight)}` : ''}`
        : `${fw(savedWeight)} × ${savedReps ?? '?'}${
            currentExercise.measureType === 'reps_per_side' ? h.perSideShort : ''
          }`;

    store.appendChatMessage(activeSession.id, {
      sender: 'user',
      text: `${currentExercise.name} · S${setNumber}: ${metricText}`,
      detail: `${rirLabel}${fatigue !== 'none' ? ` · ${fatLabel}` : ''}${
        setNote.trim() ? ` · "${setNote.trim()}"` : ''
      }`,
      badge:
        prMessage
          ? h.badgeRecord
          : fatigue === 'pain'
            ? h.badgePain
            : asIncomplete
              ? t.common.toConfirm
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

    // Se vuelve al lugar de la serie que se saca (en un circuito puede haberse borrado otra antes).
    const trimmedSets = activeDraft.setsLogged.slice(0, -1);
    const removed = activeDraft.setsLogged[activeDraft.setsLogged.length - 1];
    const prevIdx = Math.max(0, activeDraft.exerciseIds.indexOf(removed.exerciseId));
    const prevRound = removed.roundNumber ?? trimmedSets.length + 1;

    setActiveDraft({
      ...activeDraft,
      currentExerciseIdx: prevIdx,
      currentRound: prevRound,
      setsLogged: trimmedSets,
    });

    const ex = exMap.get(activeDraft.exerciseIds[prevIdx]);
    if (ex) preloadSetDefaults(ex, removed);
  };

  /** Desde la escala de esfuerzo: saca la última serie y vuelve a la carga de ese ejercicio. */
  const handleUndoFromRating = () => {
    const block = activeSession?.blocks.find((b) => b.id === pendingRating?.blockId);
    const removed = block?.sets[block.sets.length - 1];
    if (!activeSession || !block || !removed) return;
    // Se van el aviso de "bloque completado" y el mensaje de la serie.
    store.removeLastSetFromBlock(activeSession.id, block.id, 2);
    const sets = block.sets.slice(0, -1);
    const round = removed.roundNumber ?? sets.length + 1;
    setActiveDraft({
      blockId: block.id,
      mode: block.mode,
      exerciseIds: block.exerciseIds,
      targetSets: Math.max(pendingRating?.targetSets ?? round, round),
      currentRound: round,
      currentExerciseIdx: Math.max(0, block.exerciseIds.indexOf(removed.exerciseId)),
      setsLogged: sets,
    });
    const ex = exMap.get(removed.exerciseId);
    if (ex) preloadSetDefaults(ex, removed);
    restTimer.stop();
    setPendingRating(null);
    setStep('log_set');
  };

  // Las series también cambian desde afuera de este panel (al corregir o borrar una, o por voz):
  // el panel toma siempre las que quedaron guardadas.
  useEffect(() => {
    if (!activeSession || !activeDraft) return;
    const block = activeSession.blocks.find((b) => b.id === activeDraft.blockId);
    if (!block) {
      setActiveDraft(null);
      setStep('pick_exercise');
      return;
    }
    const known = activeDraft.setsLogged;
    if (block.sets.length === known.length && block.sets.every((x, i) => x === known[i])) return;
    if (block.sets.length === known.length || activeDraft.mode === 'circuit') {
      setActiveDraft({ ...activeDraft, setsLogged: block.sets });
      return;
    }
    if (block.sets.length > known.length && block.sets.length >= activeDraft.targetSets) {
      // Las que faltaban se cargaron por voz: el ejercicio quedó completo.
      setActiveDraft(null);
      setStep('pick_exercise');
      return;
    }
    setActiveDraft({
      ...activeDraft,
      setsLogged: block.sets,
      currentRound: block.sets.length + 1,
      targetSets: Math.max(activeDraft.targetSets, block.sets.length + 1),
    });
  }, [activeSession, activeDraft]);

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
    // El esfuerzo ya marcado y el ejercicio a medias no se pierden al terminar desde arriba.
    if (pendingRating) handleSubmitRating();
    if (activeDraft) store.completeBlock(activeSession.id, activeDraft.blockId);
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
    // "¿Sabías que…?": uno por sesión terminada (máximo 2 veces cada uno, nunca en 30 días).
    const tip = pickNextTip(state.tipsSeen, getTodayISO());
    if (tip) {
      store.markTipShown(tip.id);
      setFinishedTip(tip);
    }
  };

  const commitDirectWeight = () => {
    // Vacío o inválido: queda el peso que estaba.
    if (typedWeight !== null) setWeightKg(typedWeight);
    setEditingWeightDirect(false);
  };

  // Daily protein check for today
  // La app puede quedar abierta de un día para el otro: la fecha se revisa al volver.
  const [todayIso, setTodayIso] = useState(getTodayISO);
  useEffect(() => {
    const update = () => setTodayIso(getTodayISO());
    const id = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  const todayProtein = state.proteinLogs.find((p) => p.date === todayIso);
  const todayCreatine = (state.creatineLogs ?? []).find((c) => c.date === todayIso);

  // ==============================================================
  // RENDER: NO ACTIVE SESSION (START SCREEN)
  // ==============================================================
  /** Rutina completa de un día: cada ejercicio con series, repeticiones, peso sugerido y descanso. */
  const renderDayDetail = (day: RoutineDay) => (
    <ol className="stack-xs" style={{ listStyle: 'none', padding: 0, margin: '10px 0 0' }}>
      {day.exercises.map((p, i) => {
        const ex = exMap.get(p.exerciseId);
        if (!ex) return null;
        const sug = computeExerciseSuggestion(ex, state.sessions, undefined, lang);
        const rest = p.restSec >= 60 ? `${Math.round((p.restSec / 60) * 10) / 10} min` : `${p.restSec} s`;
        return (
          <li
            key={p.id}
            style={{ borderTop: i === 0 ? 'none' : '1px solid rgb(var(--ink) / 0.08)', paddingTop: i === 0 ? 0 : 8 }}
          >
            <div className="row-between" style={{ alignItems: 'flex-start', gap: 8 }}>
              <span className="font-bold text-sm">
                {i + 1}. {ex.name}
              </span>
              <span className="solid-metric-pill" style={{ flexShrink: 0 }}>
                {p.sets} × {planTarget(p, ex)}
                {sug.recommendedWeightKg ? ` · ${localNumber(sug.recommendedWeightKg)} kg` : ''}
              </span>
            </div>
            <div className="text-xs text-muted" style={{ marginTop: 2 }}>
              {lang === 'es' ? `Descanso ${rest}` : `Rest ${rest}`}
              {p.notes ? ` · ${p.notes}` : ''}
            </div>
          </li>
        );
      })}
    </ol>
  );

  if (!activeSession) {
    const lastSession = state.sessions[0];
    const lastSessionEffort = lastSession ? getSessionAverageEffort(lastSession) : null;
    return (
      <div className="stack-md">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">{h.title}</h1>
            <p className="screen-subtitle">{h.greeting(state.profile.name.trim())}</p>
          </div>
          {onRequestSignIn ? (
            <button type="button" className="btn btn-sm btn-glass" onClick={onRequestSignIn}>
              <LogIn size={15} /> {h.signIn}
            </button>
          ) : (
            <span className="badge badge-info">{h.offlineBadge}</span>
          )}
        </div>

        {finishedTip && (
          <div className="glass-card tip-card stack-xs" role="status">
            <div className="row-between">
              <span className="row-center section-label" style={{ margin: 0 }}>
                <Lightbulb size={14} /> {t.tips.eyebrow}
              </span>
              <button
                type="button"
                className="btn btn-sm btn-glass"
                aria-label={t.tips.dismiss}
                onClick={() => setFinishedTip(null)}
              >
                <X size={16} />
              </button>
            </div>
            <p className="tip-text">{tipText(finishedTip, lang)}</p>
          </div>
        )}

        {onResumeOnboarding &&
          isProfileIncomplete(state.profile) &&
          !state.profile.onboardingCardDismissed && (
            <div className="glass-card-compact stack-sm">
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div className="row-center" style={{ alignItems: 'flex-start' }}>
                  <ListChecks size={18} color="var(--accent-primary)" />
                  <div>
                    <div className="font-bold text-sm">
                      {t.setup.cardTitle} ·{' '}
                      {t.setup.cardMissing(Math.max(1, pendingSteps(state.profile).length))}
                    </div>
                    <div className="text-xs text-muted">{t.setup.cardText}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-glass"
                  aria-label={t.setup.dismiss}
                  onClick={() => store.updateProfile({ onboardingCardDismissed: true })}
                >
                  <X size={16} />
                </button>
              </div>
              <button
                type="button"
                className="btn btn-full btn-primary"
                onClick={() => onResumeOnboarding(firstPendingStep(state.profile))}
              >
                {t.setup.cardAction}
              </button>
            </div>
          )}

      <div className="desk-cols wide-left">
      <div className="desk-col">
        {/* Selector de día para arrancar */}
        <div className="glass-card stack-md">
          <div>
            <div className="section-label">{h.newSession}</div>
            <div className="font-bold" style={{ fontSize: 17 }}>
              {activeRoutine?.name}
            </div>
            <div className="text-xs text-muted" style={{ marginTop: 2 }}>
              {h.pickDayHint}
            </div>
          </div>

          {/* Pre-sesión en 2 toques */}
          <div className="grid-2">
            <button
              type="button"
              className={`btn btn-sm ${preAteBefore ? 'btn-success' : 'btn-glass'}`}
              onClick={() => setPreAteBefore((v) => !v)}
            >
              {preAteBefore ? h.ateBeforeYes : h.fasted}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${preWheyBefore ? 'btn-success' : 'btn-glass'}`}
              onClick={() => setPreWheyBefore((v) => !v)}
            >
              {preWheyBefore ? h.wheyBeforeYes : h.wheyBeforeNo}
            </button>
          </div>

          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            onClick={handleStartWorkout}
          >
            <Play size={19} fill="currentColor" />
            {h.startNamed(
              selectedDayId === 'libre'
                ? h.freeSession
                : activeRoutine?.days.find((d) => d.id === selectedDayId)?.name ?? h.freeSession
            )}
          </button>

          <div className="stack-xs">
            {activeRoutine?.days.map((day) => {
              const isSelected = selectedDayId === day.id;
              const isRecommended = recommendedDay?.id === day.id;
              return (
                <button
                  key={day.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setPickedDayId(day.id)}
                  className="glass-soft"
                  style={{
                    padding: '12px 14px',
                    textAlign: 'left',
                    borderColor: isSelected ? 'var(--accent-primary)' : undefined,
                    background: isSelected ? 'var(--accent-soft-bg)' : undefined,
                  }}
                >
                  <div className="row-between">
                    <span className="font-bold">{day.name}</span>
                    <div className="row-center">
                      {isRecommended && <span className="badge badge-info">{h.recommended}</span>}
                      <span className="text-xs text-muted">
                        {t.common.exercises(day.exercises.length)}
                      </span>
                    </div>
                  </div>
                  {!isSelected && (
                    <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                      {day.exercises
                        .slice(0, 4)
                        .map((p) => exMap.get(p.exerciseId)?.name)
                        .filter(Boolean)
                        .join(' · ')}
                      {day.exercises.length > 4 ? ` +${day.exercises.length - 4}` : ''}
                      <div style={{ marginTop: 4, color: 'var(--accent-primary)', fontWeight: 600 }}>
                        {lang === 'es' ? 'Tocá para ver la rutina completa' : 'Tap to see the full workout'}
                      </div>
                    </div>
                  )}
                  {isSelected && renderDayDetail(day)}
                </button>
              );
            })}

            <button
              type="button"
              aria-pressed={selectedDayId === 'libre'}
              onClick={() => setPickedDayId('libre')}
              className="glass-soft"
              style={{
                padding: '12px 14px',
                textAlign: 'left',
                borderColor: selectedDayId === 'libre' ? 'var(--accent-primary)' : undefined,
                background: selectedDayId === 'libre' ? 'var(--accent-soft-bg)' : undefined,
              }}
            >
              <div className="row-between">
                <span className="font-bold">{h.freeSession}</span>
                <span className="text-xs text-muted">{h.freeSessionHint}</span>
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
                  {t.split[sp]}
                </button>
              ))}
            </div>
          )}

        </div>

      </div>
      <div className="desk-col">
        {/* Chequeo diario de proteína y creatina */}
        <div className="glass-card-compact stack-sm">
          <div className="row-between">
            <div>
              <div className="font-bold text-sm">
                {h.proteinToday(state.profile.proteinGoalMin, state.profile.proteinGoalMax)}
              </div>
              <div className="text-xs text-muted">{h.proteinHint}</div>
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
          <div className="divider" />
          <div className="row-between">
            <div>
              <div className="font-bold text-sm">{h.creatineToday}</div>
              <div className="text-xs text-muted">{h.creatineHint}</div>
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
        </div>

        {/* Última sesión */}
        {lastSession && (
          <div className="glass-card-compact stack-xs">
            <div className="row-between">
              <span className="section-label" style={{ margin: 0 }}>
                {h.lastSession}
              </span>
              <span className="text-xs text-muted">{formatDateShort(lastSession.date)}</span>
            </div>
            <div className="font-bold">{lastSession.routineDayName}</div>
            <div className="text-xs text-secondary">
              {t.common.sets(lastSession.blocks.reduce((a, b) => a + b.sets.length, 0))} ·{' '}
              {lastSession.durationMin ? `${lastSession.durationMin} min` : h.notClosed}
              {lastSession.ateBefore == null
                ? ''
                : ` · ${lastSession.ateBefore ? h.withFood : h.fasted}`}
              {lastSessionEffort !== null
                ? ` · ${t.common.effortOutOf10(lastSessionEffort)}`
                : ''}
            </div>
          </div>
        )}
      </div>
      </div>
      </div>
    );
  }

  // ==============================================================
  // RENDER: ACTIVE SESSION (CHAT-GUIDED LOGGER)
  // ==============================================================
  const sessionMuscleCounts = getSessionSetsByMuscle(activeSession, state.exercises);
  const totalSessionSets = activeSession.blocks.reduce((a, b) => a + b.sets.length, 0);
  const nonEmptyBlocks = activeSession.blocks.filter((b) => b.sets.length > 0);
  const sessionAvgEffort = getSessionAverageEffort(activeSession);
  const differsFromPrevious =
    previousSetForCurrentExercise != null &&
    ((previousSetForCurrentExercise.weightKg !== null &&
      previousSetForCurrentExercise.weightKg !== weightKg) ||
      (currentExercise?.measureType === 'time'
        ? (previousSetForCurrentExercise.durationSec ?? durationSec) !== durationSec
        : (previousSetForCurrentExercise.reps ?? reps) !== reps));
  const sessionLog = groupSetsByExercise(activeSession, exMap);
  const hasPlan = Boolean(activeRoutineDay && activeRoutineDay.exercises.length > 0);
  const startMs = new Date(activeSession.startTime).getTime();
  const lastActivityMs = activeSession.blocks
    .flatMap((b) => b.sets)
    .reduce(
      (max, s) => Math.max(max, new Date(s.timestamp).getTime() || 0),
      startMs
    );
  const isStale = Date.now() - lastActivityMs > STALE_SESSION_MS;
  /** Duración que va a quedar guardada si se termina ahora. */
  const sessionMin = Math.max(
    1,
    Math.round(
      isStale && lastActivityMs > startMs ? (lastActivityMs - startMs) / 60000 : elapsedSec / 60
    )
  );
  const editing = activeSession.blocks
    .flatMap((block) => block.sets.map((set) => ({ block, set })))
    .find(({ set }) => set.id === editingSetId);
  /** Serie cargada: se toca para corregirla. */
  const setPill = (s: LoggedSet, isTime: boolean) => {
    const text = isTime ? `${s.durationSec ?? '?'} s` : `${fw(s.weightKg)} × ${s.reps ?? '?'}`;
    return (
      <button
        key={s.id}
        type="button"
        className={`solid-metric-pill text-xs ${s.fatigue === 'pain' ? 'is-pain' : ''}`}
        aria-label={t.setEditor.edit(text)}
        title={s.fatigue === 'pain' ? h.badgePain : s.toConfirm ? t.common.toConfirm : undefined}
        onClick={() => setEditingSetId(s.id)}
      >
        {text}
        {s.toConfirm ? ' *' : ''}
        {s.fatigue === 'pain' ? ' ⚠' : ''}
      </button>
    );
  };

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
                <span className="badge badge-success" title={h.screenOnTitle}>
                  <Sun size={11} /> {h.screenOn}
                </span>
              )}
            </div>
            <div className="text-xs text-muted tabular">
              {h.hudStats(
                formatTimeHM(activeSession.startTime),
                formatSeconds(elapsedSec),
                totalSessionSets
              )}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => setShowFinishSheet(true)}
          >
            {h.finish}
          </button>
        </div>

        {/* Comandos rápidos */}
        <div
          className={`chip-scroll ${
            step === 'log_set' && restTimer.status !== 'idle' ? 'hide-on-phone' : ''
          }`}
        >
          <button type="button" className="chip" onClick={() => setShowPendingSheet(true)}>
            <ClipboardList size={14} /> {h.whatsLeft}
          </button>
          <button type="button" className="chip" onClick={() => setShowSummarySheet(true)}>
            <FileBarChart2 size={14} /> {h.summary}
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
                      {restTimer.status === 'done' ? h.restDone : h.rest}
                    </div>
                    <div className="font-bold tabular" style={{ fontSize: 20, lineHeight: 1.1 }}>
                      {restTimer.status === 'done'
                        ? h.nextSet
                        : formatSeconds(restTimer.remainingSec)}
                    </div>
                  </div>
                </div>
                <div className="row-center">
                  {restTimer.status === 'running' && (
                    <button
                      type="button"
                      className="btn btn-sm btn-glass"
                      onClick={() => restTimer.adjust(-15)}
                    >
                      -15s
                    </button>
                  )}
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
                    aria-label={h.closeRest}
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

      {isStale && (
        <div
          className="glass-card-compact row-center text-sm"
          style={{
            borderColor: 'var(--warning-border)',
            background: 'var(--warning-bg)',
            color: 'var(--warning)',
          }}
        >
          <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>
            {h.staleSession(
              `${formatDateShort(activeSession.date)} ${formatTimeHM(activeSession.startTime)}`
            )}
          </span>
        </div>
      )}

      <div className="desk-cols wide-left">
      <div className="desk-col">
      {/* PANEL INTERACTIVO GUIADO (SIN TECLADO) */}
      <div className="glass-card stack-md" style={{ borderColor: 'var(--glass-border-strong)' }}>
        {/* PASO 1: ¿QUÉ HICISTE? */}
        {step === 'rate_effort' && pendingRating && (
          <div className="stack-md">
            <div className="row-between">
              <div>
                <div className="section-label">{h.effortScale(pendingRating.label)}</div>
                <div className="font-bold" style={{ fontSize: 17 }}>
                  {h.ratingQuestion}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-glass"
                onClick={() => handleSubmitRating(true)}
              >
                {t.common.skip}
              </button>
            </div>
            {ratedBlock && ratedBlock.sets.length > 0 && (
              <div className="glass-soft stack-sm" style={{ padding: '10px 12px' }}>
                {ratedBlock.exerciseIds.map((id) => {
                  const ex = exMap.get(id);
                  const sets = ratedBlock.sets.filter((s) => s.exerciseId === id);
                  if (!ex || sets.length === 0) return null;
                  const next = computeExerciseSuggestion(ex, state.sessions, undefined, lang);
                  return (
                    <div key={id} className="stack-xs">
                      {ratedBlock.exerciseIds.length > 1 && (
                        <span className="font-bold text-xs">{ex.name}</span>
                      )}
                      <div className="chip-row">
                        {sets.map((s) => setPill(s, ex.measureType === 'time'))}
                      </div>
                      <span className="text-xs text-muted">
                        {t.setEditor.next(
                          `${next.recommendedWeightKg !== null ? `${fw(next.recommendedWeightKg)} · ` : ''}${next.recommendedReps}`
                        )}
                      </span>
                    </div>
                  );
                })}
                <div className="row-between">
                  <span className="text-xs text-muted">{t.setEditor.hint}</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-glass"
                    style={{ flexShrink: 0 }}
                    onClick={handleUndoFromRating}
                    title={h.undoTitle}
                    aria-label={h.undoTitle}
                  >
                    <Undo2 size={14} /> {h.undo}
                  </button>
                </div>
              </div>
            )}
            <div className="grid-5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`btn ${effortValue === n ? 'btn-primary' : 'btn-solid'}`}
                  style={{ minHeight: 52, fontSize: 18 }}
                  aria-pressed={effortValue === n}
                  onClick={() => setRatingEffort(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="text-xs text-muted">
              {effortValue !== null
                ? `${effortValue}/10 · ${t.effort[effortValue]}`
                : h.effortHint}
            </div>
            <div>
              <div className="section-label">{h.enjoyQuestion}</div>
              <div className="grid-3" style={{ marginTop: 8 }}>
                {(['liked', 'neutral', 'disliked'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`btn ${enjoymentValue === value ? 'btn-primary' : 'btn-solid'}`}
                    aria-pressed={enjoymentValue === value}
                    onClick={() => setRatingEnjoyment(value)}
                  >
                    {t.enjoyment[value]}
                  </button>
                ))}
              </div>
            </div>
            <div className="save-dock">
              <button
                type="button"
                className="btn btn-lg btn-full btn-primary"
                disabled={effortValue === null && enjoymentValue === null}
                onClick={() => handleSubmitRating()}
              >
                {h.saveAndContinue}
              </button>
            </div>
          </div>
        )}

        {step === 'pick_exercise' && (
          <div className="stack-sm">
            <div>
              <div className="section-label">{h.step1}</div>
              <div className="font-bold" style={{ fontSize: 17 }}>
                {h.whatNow}
              </div>
            </div>

            {activeRoutineDay && hasPlan && pendingRoutineExercises.length === 0 && totalSessionSets > 0 && (
              <div
                className="glass-soft row-between"
                style={{
                  padding: '12px 13px',
                  borderColor: 'var(--success-border)',
                  background: 'var(--success-bg)',
                }}
              >
                <div className="row-center text-sm font-bold" style={{ color: 'var(--success)' }}>
                  <Sparkles size={17} /> {h.allDone(activeRoutineDay.name)}
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setShowFinishSheet(true)}
                >
                  {h.finishSession}
                </button>
              </div>
            )}

            {/* Ejercicios del día primero */}
            {pendingRoutineExercises.length > 0 && (
              <div className="stack-xs">
                <div className="text-xs text-muted">{h.pendingOf(activeRoutineDay?.name ?? '')}</div>
                {pendingRoutineExercises.map((planned) => {
                  const ex = exMap.get(planned.exerciseId);
                  const info = pendingInfo.get(planned.exerciseId);
                  if (!ex || !info) return null;
                  const { suggestion: sug, lastWeight } = info;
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
                          {isSkipped && <span className="badge badge-muted">{h.skipped}</span>}
                        </div>
                        <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                          {h.plan}: {planned.sets}×{planTarget(planned, ex)}
                          {lastWeight !== null ? ` · ${h.lastShort}: ${fw(lastWeight)}` : ''}
                          {sug.action === 'increase' && sug.recommendedWeightKg !== null
                            ? ` · ${h.raiseTo(fw(sug.recommendedWeightKg))}`
                            : ''}
                        </div>
                      </button>

                      <button
                        type="button"
                        className="btn btn-sm btn-glass"
                        title={h.busyTitle}
                        onClick={() => setReplacementFor(ex)}
                      >
                        <RefreshCw size={14} /> {h.busy}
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
                {showAllExercises ? h.hideSearch : h.pickFromCatalog}
              </button>

              {(showAllExercises || pendingRoutineExercises.length === 0) && (
                <div className="stack-xs">
                  <input
                    className="input"
                    placeholder={h.searchPlaceholder}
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
                              {t.muscles[ex.primaryMuscle]}
                            </div>
                          </div>
                          {done ? (
                            <span className="badge badge-success">{h.done}</span>
                          ) : (
                            <span className="text-xs text-muted">{h.pick}</span>
                          )}
                        </button>
                      );
                    })}
                    {filteredCatalog.length === 0 && (
                      <div className="text-xs text-muted" style={{ padding: 10, textAlign: 'center' }}>
                        {h.noMatches(searchQuery)}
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
              <span className="font-bold">{h.criteriaWarning}</span>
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
                {h.pickAnother}
              </button>
              <button
                type="button"
                className="btn btn-warning"
                onClick={() => handlePickExercise(pendingExercise, true)}
              >
                {h.continueAnyway}
              </button>
            </div>
          </div>
        )}

        {/* PASO 2: ¿CÓMO LO HICISTE? */}
        {step === 'pick_mode' && pendingExercise && (
          <div className="stack-sm">
            <div className="row-between">
              <div>
                <div className="section-label">{h.step2(pendingExercise.name)}</div>
                <div className="font-bold" style={{ fontSize: 17 }}>
                  {h.howQuestion}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-glass"
                onClick={() => setStep('pick_exercise')}
              >
                {h.change}
              </button>
            </div>
            <div className="grid-2">
              <button
                type="button"
                className="btn btn-lg btn-primary"
                style={{ flexDirection: 'column', gap: 3, minHeight: 74 }}
                onClick={() => handleChooseMode('individual')}
              >
                <span>{h.individual}</span>
                <span className="text-xs" style={{ opacity: 0.85, fontWeight: 500 }}>
                  {h.individualHint}
                </span>
              </button>
              <button
                type="button"
                className="btn btn-lg btn-glass"
                style={{ flexDirection: 'column', gap: 3, minHeight: 74 }}
                onClick={() => handleChooseMode('circuit')}
              >
                <span>{h.circuit}</span>
                <span className="text-xs text-muted" style={{ fontWeight: 500 }}>
                  {h.circuitHint}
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
                <div className="section-label">{h.buildCircuit}</div>
                <div className="font-bold">{h.buildCircuitHint}</div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-glass"
                onClick={() => setStep('pick_mode')}
              >
                {t.common.back}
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
              placeholder={h.circuitFilter}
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
                      background: selected ? 'var(--accent-soft-bg)' : undefined,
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
                      <div className="text-xs text-muted">{t.muscles[ex.primaryMuscle]}</div>
                    </div>
                    {selected ? (
                      <Check size={16} color="var(--accent-primary)" />
                    ) : (
                      <Plus size={16} />
                    )}
                  </button>
                );
              })}
              {circuitCandidates.length === 0 && (
                <div className="text-xs text-muted" style={{ padding: 10, textAlign: 'center' }}>
                  {h.noMatches(circuitSearch)}
                </div>
              )}
            </div>

            <div>
              <div className="text-xs text-muted" style={{ marginBottom: 6 }}>
                {h.rounds}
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
              {h.startCircuit(circuitSelection.length, circuitRounds)}
            </button>
          </div>
        )}

        {/* PASO 3: ¿CUÁNTAS SERIES? */}
        {step === 'pick_sets' && pendingExercise && (
          <div className="stack-sm">
            <div className="row-between">
              <div>
                <div className="section-label">{h.step3(pendingExercise.name)}</div>
                <div className="font-bold" style={{ fontSize: 17 }}>
                  {h.howManySets}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-glass"
                onClick={() => setStep('pick_mode')}
              >
                {t.common.back}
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
            {plannedByExerciseId.has(pendingExercise.id) && (
              <div className="text-xs text-muted">
                {h.highlightedByRoutine(plannedByExerciseId.get(pendingExercise.id)?.sets ?? 4)}
              </div>
            )}
          </div>
        )}

        {/* PASO 4–6: CARGA DE SERIE CON NÚMEROS EN ALTO CONTRASTE */}
        {step === 'log_set' && activeDraft && currentExercise && (
          <div className="stack-md">
            {/* Cabecera del ejercicio + siempre visible: última vez y objetivo */}
            <div className="stack-xs">
              <div className="row-between">
                <div className="row-center">
                  <span className="badge badge-info">
                    {activeDraft.mode === 'circuit'
                      ? h.roundOf(activeDraft.currentRound, activeDraft.targetSets)
                      : h.setOf(activeDraft.currentRound, activeDraft.targetSets)}
                  </span>
                  {activeDraft.setsLogged.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-glass"
                      onClick={handleUndoLastSet}
                      title={h.undoTitle}
                      aria-label={h.undoTitle}
                    >
                      <Undo2 size={14} /> <span className="hide-on-small">{h.undo}</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-glass"
                  onClick={() => setReplacementFor(currentExercise)}
                >
                  <RefreshCw size={14} /> {h.change}
                </button>
              </div>
              <div className="row-between">
                <div className="font-bold" style={{ fontSize: 18 }}>
                  {currentExercise.name}
                </div>
                {hasTechnique(currentExercise.id) && (
                  <button
                    type="button"
                    className="technique-link"
                    style={{ flexShrink: 0 }}
                    onClick={() => setTechniqueEx(currentExercise)}
                  >
                    <PlayCircle size={16} aria-hidden="true" /> {techniqueLabel(lang)}
                  </button>
                )}
              </div>

              <div className="glass-soft" style={{ padding: '9px 11px' }}>
                <div className="row-between text-xs" style={{ gap: 8 }}>
                  <span className="text-muted">{h.lastTime}</span>
                  <span className="font-bold tabular" style={{ textAlign: 'right' }}>
                    {currentLastPerf
                      ? summarizeSets(
                          currentLastPerf.sets.map((s) =>
                            currentExercise.measureType === 'time'
                              ? `${s.durationSec ?? '?'} s`
                              : `${s.reps ?? '?'}×${fw(s.weightKg)}`
                          ),
                          t.common.sets
                        )
                      : h.firstTime}
                  </span>
                </div>
                <div className="row-between text-xs" style={{ marginTop: 4, gap: 8 }}>
                  <span className="text-muted">{h.targetToday}</span>
                  <span
                    className="font-bold"
                    style={{ color: 'var(--accent-primary)', textAlign: 'right' }}
                  >
                    {currentSuggestion?.recommendedWeightKg !== null &&
                    currentSuggestion?.recommendedWeightKg !== undefined
                      ? `${fw(currentSuggestion.recommendedWeightKg)} · `
                      : ''}
                    {currentExercise.measureType === 'time'
                      ? currentPlanned?.targetTimeSec
                        ? planTarget(currentPlanned, currentExercise)
                        : currentSuggestion?.recommendedReps
                      : currentPlanned && (currentPlanned.repMin || currentPlanned.repMax)
                        ? `${planTarget(currentPlanned, currentExercise)} reps`
                        : currentSuggestion?.recommendedReps}
                  </span>
                </div>
              </div>
            </div>

            {/* La serie nueva ya viene con los valores de la anterior: guardar es repetirla.
                El botón solo aparece si los cambiaste y querés volver. */}
            {previousSetForCurrentExercise && differsFromPrevious && (
              <button
                type="button"
                className="btn btn-sm btn-glass btn-full"
                onClick={handleCopyPreviousSet}
              >
                <Copy size={15} />
                {h.sameAsPrevious(
                  currentExercise.measureType === 'time'
                    ? `${previousSetForCurrentExercise.durationSec ?? 30} s`
                    : `${fw(previousSetForCurrentExercise.weightKg)} × ${previousSetForCurrentExercise.reps ?? 12}`
                )}
              </button>
            )}

            {/* PESO (FONDO SÓLIDO DE ALTO CONTRASTE + TOQUE DIRECTO OPCIONAL) */}
            <div className="stack-xs">
              <div className="row-between">
                <span className="section-label" style={{ margin: 0 }}>
                  {h.weight} {currentExercise.equipment === 'mancuernas' ? h.perHand : ''}
                </span>
                {currentExercise.equipment === 'peso_corporal' ? (
                  <button
                    type="button"
                    className="text-xs tap-text"
                    style={{ color: 'var(--accent-primary)' }}
                    onClick={() => {
                      setWeightKg(0);
                      setEditingWeightDirect(false);
                    }}
                  >
                    {h.useBodyweight}
                  </button>
                ) : (
                  <span className="text-xs text-muted">{h.tapToType}</span>
                )}
              </div>

              <div className="weight-stepper-grid">
                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ padding: 0, fontSize: 13 }}
                  aria-label={t.setEditor.less(5)}
                  onClick={() => stepWeight(-5)}
                >
                  -5
                </button>
                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ padding: 0, fontSize: 13 }}
                  aria-label={t.setEditor.less(weightStepSmall)}
                  onClick={() => stepWeight(-weightStepSmall)}
                >
                  -{localNumber(weightStepSmall)}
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
                      aria-label={t.common.weightKgPlaceholder}
                      value={weightDraftText}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setWeightDraftText(e.target.value)}
                      onBlur={commitDirectWeight}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitDirectWeight();
                        if (e.key === 'Escape') setEditingWeightDirect(false);
                      }}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    className="solid-metric-box"
                    onClick={() => {
                      setWeightDraftText(localNumber(weightKg));
                      setEditingWeightDirect(true);
                    }}
                    title={h.tapToTypeTitle}
                  >
                    <span
                      className="solid-big-number"
                      style={localNumber(weightKg).length > 4 ? { fontSize: 28 } : undefined}
                    >
                      {weightKg === 0 ? h.bodyweightShort : localNumber(weightKg)}
                    </span>
                    <span className="solid-unit">{weightKg === 0 ? h.noExtraLoad : 'kg'}</span>
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ padding: 0, fontSize: 13 }}
                  aria-label={t.setEditor.more(weightStepSmall)}
                  onClick={() => stepWeight(weightStepSmall)}
                >
                  +{localNumber(weightStepSmall)}
                </button>
                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ padding: 0, fontSize: 13 }}
                  aria-label={t.setEditor.more(5)}
                  onClick={() => stepWeight(5)}
                >
                  +5
                </button>
              </div>
            </div>

            {/* REPETICIONES O TIEMPO (FONDO SÓLIDO DE ALTO CONTRASTE) */}
            <div className="stack-xs">
              <div className="section-label" style={{ margin: 0 }}>
                {currentExercise.measureType === 'time'
                  ? h.timeSeconds
                  : currentExercise.measureType === 'reps_per_side'
                    ? h.repsPerSide
                    : h.reps}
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
                  aria-label={t.setEditor.less(currentExercise.measureType === 'time' ? 5 : 1)}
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
                      ? h.unitSeconds
                      : currentExercise.measureType === 'reps_per_side'
                        ? h.unitRepsSide
                        : h.unitReps}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-solid"
                  style={{ fontSize: 22 }}
                  aria-label={t.setEditor.more(currentExercise.measureType === 'time' ? 5 : 1)}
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
                      aria-pressed={isActive}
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
                {h.rirQuestion}
              </div>
              <div className="chip-row">
                {RIR_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`chip ${rir === opt.value ? 'active' : ''}`}
                    style={{ flex: '1 1 auto', justifyContent: 'center' }}
                    aria-pressed={rir === opt.value}
                    onClick={() => setRir(opt.value)}
                  >
                    <span>{t.rir[opt.value].label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Lo opcional queda plegado para que la serie entre en una pantalla */}
            <button
              type="button"
              className="more-toggle"
              aria-expanded={showMore}
              onClick={() => setShowMore((v) => !v)}
            >
              <span>
                {h.moreOptions}
                {fatigue !== 'none' ? ` · ${t.fatigue[fatigue]}` : ''}
              </span>
              <ChevronDown size={16} style={{ transform: showMore ? 'rotate(180deg)' : undefined }} />
            </button>
            {showMore && (
              <>
            {/* ¿QUÉ TE FRENÓ? (FATIGA OPCIONAL) */}
            <div className="stack-xs">
              <div className="section-label" style={{ margin: 0 }}>
                {h.fatigueQuestion}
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
                      aria-pressed={active}
                      onClick={() => setFatigue(opt.value)}
                    >
                      {t.fatigue[opt.value]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nota rápida opcional */}
            {showNoteInput ? (
              <input
                className="input"
                placeholder={h.notePlaceholder}
                aria-label={h.notePlaceholder}
                value={setNote}
                onChange={(e) => setSetNote(e.target.value)}
              />
            ) : (
              <button
                type="button"
                className="text-xs text-muted tap-text"
                style={{ alignSelf: 'flex-start', textDecoration: 'underline' }}
                onClick={() => setShowNoteInput(true)}
              >
                {h.addNote}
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
                  {h.confirmQuestion}
                </div>
                <div className="grid-3">
                  <button
                    type="button"
                    className="btn btn-sm btn-solid"
                    onClick={() => handleSaveSet('missing_reps')}
                  >
                    {h.missingReps}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-solid"
                    onClick={() => handleSaveSet('missing_weight')}
                  >
                    {h.missingWeight}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-solid"
                    onClick={() => handleSaveSet('check_both')}
                  >
                    {h.checkBoth}
                  </button>
                </div>
              </div>
            )}

              <div className="grid-3">
                <button
                  type="button"
                  className={`btn btn-sm ${showConfirmOptions ? 'btn-warning' : 'btn-glass'}`}
                  onClick={() => setShowConfirmOptions((v) => !v)}
                >
                  {t.common.toConfirm}
                </button>
                <button type="button" className="btn btn-sm btn-glass" onClick={handleAddExtraSet}>
                  {h.extraSet}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-glass"
                  onClick={handleFinishBlockEarly}
                >
                  {h.closeBlock}
                </button>
              </div>
              </>
            )}

            {/* GUARDAR: siempre a la vista, arriba de la barra de navegación */}
            <div className="save-dock">
              <button
                type="button"
                className="btn btn-lg btn-primary btn-full"
                onClick={() => handleSaveSet('none')}
              >
                <CheckCircle2 size={20} />
                {h.saveSet(activeDraft.currentRound, activeDraft.targetSets)}
              </button>
            </div>
          </div>
        )}
      </div>
      </div>
      <div className="desk-col">
      {/* LO QUE VA DE LA SESIÓN: una fila por ejercicio, aunque se haya hecho en varios bloques */}
      {sessionLog.length > 0 && (
        <div className="glass-card stack-sm">
          <div>
            <div className="font-bold">{h.logTitle}</div>
            <div className="text-xs text-muted">{t.setEditor.hint}</div>
          </div>
          {sessionLog.map(({ id, name, sets, isTime }) => (
            <div key={id} className="session-log-row">
              <div className="row-between">
                <span className="font-bold text-sm">{name}</span>
                <span className="text-xs text-muted">{t.common.sets(sets.length)}</span>
              </div>
              <div className="chip-row">
                {sets.map((s) => setPill(s, isTime))}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
      </div>

      {/* SHEET: CORREGIR UNA SERIE */}
      <BottomSheet
        closeLabel={t.common.close}
        open={Boolean(editing)}
        title={
          editing
            ? t.setEditor.title(exMap.get(editing.set.exerciseId)?.name ?? '', editing.set.setNumber)
            : ''
        }
        onClose={() => setEditingSetId(null)}
      >
        {editing && (
          <SetEditor
            key={editing.set.id}
            store={store}
            language={lang}
            sessionId={activeSession.id}
            block={editing.block}
            set={editing.set}
            exercise={exMap.get(editing.set.exerciseId)}
            onDone={() => setEditingSetId(null)}
          />
        )}
      </BottomSheet>

      {/* SHEET: MÁQUINA OCUPADA / REEMPLAZOS */}
      <BottomSheet
        closeLabel={t.common.close}
        open={Boolean(replacementFor)}
        title={replacementFor ? h.busySheetTitle(replacementFor.name) : h.swaps}
        onClose={() => setReplacementFor(null)}
      >
        {replacementFor && (
          <div className="stack-md">
            <p className="text-sm text-secondary" style={{ margin: 0 }}>
              {h.swapIntroBefore}
              <strong>{t.muscles[replacementFor.primaryMuscle]}</strong>
              {h.swapIntroAfter}
            </p>

            <div className="stack-xs">
              <div className="section-label">{h.suggestedSwaps}</div>
              {!replacementFor.replacementIds.some((id) => exMap.has(id)) && (
                <p className="text-sm text-muted" style={{ margin: 0 }}>{h.noSwaps}</p>
              )}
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
                      handlePickExercise(alt);
                    }}
                  >
                    <div>
                      <div className="font-bold">{alt.name}</div>
                      <div className="text-xs text-muted">
                        {t.muscles[alt.primaryMuscle]} · {h.sameStimulus}
                      </div>
                    </div>
                    <span className="badge badge-info">{h.use}</span>
                  </button>
                ))}
            </div>

            {/* Con series ya cargadas no se puede "volver después": se termina con las que hay. */}
            {activeDraft && activeDraft.setsLogged.length > 0 ? (
              <button
                type="button"
                className="btn btn-glass btn-full"
                onClick={() => {
                  setReplacementFor(null);
                  handleFinishBlockEarly();
                }}
              >
                <Check size={17} /> {h.closeBlock}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-glass btn-full"
                onClick={() => handleSkipMachine(replacementFor.id)}
              >
                <SkipForward size={17} /> {h.skipLater}
              </button>
            )}
          </div>
        )}
      </BottomSheet>

      {/* SHEET: ¿QUÉ ME FALTA? */}
      <BottomSheet
        closeLabel={t.common.close}
        open={showPendingSheet}
        title={h.whatsLeftTitle}
        onClose={() => setShowPendingSheet(false)}
      >
        <div className="stack-md">
          <div>
            <div className="section-label">{h.pendingCount(pendingRoutineExercises.length)}</div>
            {!hasPlan ? (
              <p className="text-xs text-muted">{h.noPlan}</p>
            ) : pendingRoutineExercises.length === 0 ? (
              <div className="glass-soft" style={{ padding: 14 }}>
                <div className="row-center" style={{ color: 'var(--success)' }}>
                  <Sparkles size={18} />
                  <span className="font-bold">{h.allPlannedDone}</span>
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
                      onClick={() =>
                        // El que ya estás cargando sigue donde estaba.
                        activeDraft?.exerciseIds.includes(ex.id)
                          ? setShowPendingSheet(false)
                          : handlePickExercise(ex)
                      }
                    >
                      <div>
                        <div className="font-bold text-sm">{ex.name}</div>
                        <div className="text-xs text-muted">
                          {p.sets}×{planTarget(p, ex)}
                        </div>
                      </div>
                      <span className="badge badge-info">{h.start}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="section-label">{h.doneInOrder}</div>
            {nonEmptyBlocks.length === 0 ? (
              <p className="text-xs text-muted">{h.noSetsYet}</p>
            ) : (
              <div className="stack-xs">
                {nonEmptyBlocks.map((b, i) => (
                  <div key={b.id} className="glass-soft" style={{ padding: '10px 12px' }}>
                    <div className="row-between">
                      <span className="font-bold text-sm">
                        {i + 1}. {b.exerciseIds.map((id) => exMap.get(id)?.name).join(' + ')}
                      </span>
                      <span className="badge badge-success">{t.common.sets(b.sets.length)}</span>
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
        closeLabel={t.common.close}
        open={showSummarySheet}
        title={h.summaryTitle}
        onClose={() => setShowSummarySheet(false)}
      >
        <div className="stack-md">
          <div className="grid-3">
            <div className="solid-metric-box">
              <span className="font-bold" style={{ fontSize: 22 }}>
                {totalSessionSets}
              </span>
              <span className="solid-unit">{h.kpiSets}</span>
            </div>
            <div className="solid-metric-box">
              <span className="font-bold" style={{ fontSize: 22 }}>
                {sessionMin}m
              </span>
              <span className="solid-unit">{h.kpiTime}</span>
            </div>
            <div className="solid-metric-box">
              <span className="font-bold" style={{ fontSize: 22 }}>
                {nonEmptyBlocks.length}
              </span>
              <span className="solid-unit">{h.kpiBlocks}</span>
            </div>
          </div>

          <div>
            <div className="section-label">{h.setsByMuscle}</div>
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
                    <span className="font-bold text-sm">{t.muscles[muscle]}</span>
                    <span className="solid-metric-pill">{t.common.sets(count)}</span>
                  </div>
                ))}
              {totalSessionSets === 0 && (
                <p className="text-xs text-muted">{h.firstSetHint}</p>
              )}
            </div>
          </div>

          {nonEmptyBlocks.length > 0 && (
            <div>
              <div className="row-between">
                <div className="section-label">{h.effortByExercise}</div>
                {sessionAvgEffort !== null && (
                  <span className="text-xs text-muted">
                    {h.kpiEffort}{' '}
                    <span className="solid-metric-pill">
                      {formatNumber(sessionAvgEffort, lang)}/10
                    </span>
                  </span>
                )}
              </div>
              <div className="stack-xs">
                {nonEmptyBlocks.map((b) => (
                  <div
                    key={b.id}
                    className="row-between glass-soft"
                    style={{ padding: '8px 12px', gap: 8 }}
                  >
                    <span className="font-bold text-sm">
                      {b.exerciseIds
                        .map((id) => exMap.get(id)?.name)
                        .filter(Boolean)
                        .join(' + ')}
                    </span>
                    <div className="row-center">
                      {b.enjoyment && (
                        <span
                          className={`badge ${
                            b.enjoyment === 'liked'
                              ? 'badge-success'
                              : b.enjoyment === 'disliked'
                                ? 'badge-danger'
                                : 'badge-muted'
                          }`}
                        >
                          {t.enjoyment[b.enjoyment]}
                        </span>
                      )}
                      {typeof b.effort === 'number' ? (
                        <span className="solid-metric-pill" title={t.effort[b.effort]}>
                          {b.effort}/10
                        </span>
                      ) : (
                        <span className="text-xs text-muted">{h.notRated}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showSummarySheet && totalSessionSets > 0 && (
            <div>
              <div className="section-label">{h.nextWeights}</div>
              <div className="stack-xs">
                {Array.from(completedExerciseIds).map((exId) => {
                  const ex = exMap.get(exId);
                  if (!ex) return null;
                  const sug = computeExerciseSuggestion(ex, state.sessions, undefined, lang);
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
                            ? fw(sug.recommendedWeightKg)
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
        closeLabel={t.common.close}
        open={showFinishSheet}
        title={h.finishSession}
        onClose={() => setShowFinishSheet(false)}
      >
        <div className="stack-md">
          <div className="glass-soft row-between" style={{ padding: '10px 13px' }}>
            <div className="row-center">
              <Clock size={16} color="var(--accent-primary)" />
              <span className="text-sm">
                {h.autoDuration} <strong>{sessionMin} min</strong>
              </span>
            </div>
            <span className="badge badge-info">{t.common.sets(totalSessionSets)}</span>
          </div>

          <div className="stack-xs">
            <div className="row-between">
              <span className="section-label" style={{ margin: 0 }}>
                <Flame size={12} style={{ verticalAlign: 'middle' }} /> {h.exhaustion}
              </span>
              <span className="solid-metric-pill">{exhaustion}/10</span>
            </div>
            <div className="grid-6" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`btn btn-sm ${exhaustion === n ? 'btn-primary' : 'btn-solid'}`}
                  aria-pressed={exhaustion === n}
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
                {h.sleep}
              </span>
              <span className="solid-metric-pill">{sleepQuality}/10</span>
            </div>
            <div className="grid-6" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`btn btn-sm ${sleepQuality === n ? 'btn-primary' : 'btn-solid'}`}
                  aria-pressed={sleepQuality === n}
                  onClick={() => setSleepQuality(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="stack-xs">
            <div className="section-label" style={{ margin: 0 }}>
              {h.ateBeforeQuestion}
            </div>
            <div className="grid-2">
              <button
                type="button"
                className={`btn btn-sm ${finishAteBefore ? 'btn-primary' : 'btn-glass'}`}
                aria-pressed={finishAteBefore}
                onClick={() => setFinishAteBefore(true)}
              >
                {h.ateYes}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${!finishAteBefore ? 'btn-primary' : 'btn-glass'}`}
                aria-pressed={!finishAteBefore}
                onClick={() => setFinishAteBefore(false)}
              >
                {h.ateNo}
              </button>
            </div>
          </div>

          <div className="stack-xs">
            <div className="section-label" style={{ margin: 0 }}>
              {h.wheyTitle}
            </div>
            <div className="grid-4">
              {(['antes', 'despues', 'ambos', 'no'] as WheyTiming[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  className={`btn btn-sm ${finishWhey === w ? 'btn-primary' : 'btn-glass'}`}
                  aria-pressed={finishWhey === w}
                  onClick={() => setFinishWhey(w)}
                >
                  {t.whey[w]}
                </button>
              ))}
            </div>
          </div>

          <textarea
            className="textarea"
            placeholder={h.notesPlaceholder}
            value={finishNotes}
            onChange={(e) => setFinishNotes(e.target.value)}
          />

          <button
            type="button"
            className="btn btn-lg btn-primary btn-full"
            onClick={handleConfirmFinishSession}
          >
            <Dumbbell size={18} /> {h.saveAndFinish}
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
              <Trash2 size={15} /> {h.discardEmpty}
            </button>
          )}
        </div>
      </BottomSheet>
      <TechniqueSheet exercise={techniqueEx} language={lang} onClose={() => setTechniqueEx(null)} />
    </div>
  );
}
