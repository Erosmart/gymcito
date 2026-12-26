import { useCallback, useEffect, useRef, useState } from 'react';
import { mergeStates } from '../auth/mergeState';
import { INITIAL_APP_STATE, SEED_VERSION } from '../data/seedData';
import type {
  AppState,
  BodyMeasurement,
  ChatMessage,
  Enjoyment,
  Exercise,
  LoggedSet,
  PlannedExercise,
  Routine,
  RoutineDay,
  Session,
  SessionBlock,
  SplitGroup,
  TipSeen,
  UserProfile,
  WheyTiming,
} from '../types/gym';
import { recordTipShown } from '../data/tips';
import { getTodayISO, sessionEnd, uid } from '../utils/calculations';

const STORAGE_KEY = 'gymcito_app_state_v1';

const INJURY_AREAS = new Set(['rodilla', 'hombro', 'espalda_baja', 'cuello', 'muneca', 'otra']);

/** Contadores de "¿Sabías que…?": descarta entradas con forma inválida (vienen de la nube). */
function normalizeTipsSeen(input: unknown): Record<string, TipSeen> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const out: Record<string, TipSeen> = {};
  for (const [id, value] of Object.entries(input as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const v = value as Partial<TipSeen>;
    if (typeof v.count !== 'number' || !Number.isFinite(v.count) || v.count < 0) continue;
    if (typeof v.lastShown !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.lastShown)) continue;
    out[id] = { count: Math.floor(v.count), lastShown: v.lastShown };
  }
  return out;
}

/** Número finito o null (un texto numérico de un respaldo editado a mano también sirve). */
function numberOrNull(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

const isObject = (x: unknown): boolean => Boolean(x) && typeof x === 'object';

/** Perfil: completa con los valores iniciales y limpia los campos nuevos del onboarding. */
function normalizeProfile(input: unknown): UserProfile {
  const raw = input && typeof input === 'object' ? (input as Partial<UserProfile>) : {};
  const profile: UserProfile = { ...INITIAL_APP_STATE.profile, ...raw };
  if (profile.injuries !== undefined) {
    profile.injuries = Array.isArray(profile.injuries)
      ? profile.injuries.filter((a) => INJURY_AREAS.has(a))
      : undefined;
  }
  if (profile.injuriesNote !== undefined && typeof profile.injuriesNote !== 'string') {
    profile.injuriesNote = undefined;
  }
  if (profile.onboardingStatus !== 'pending' && profile.onboardingStatus !== 'done') {
    profile.onboardingStatus = undefined;
  }
  if (
    profile.trainingDaysPerWeek !== undefined &&
    (typeof profile.trainingDaysPerWeek !== 'number' ||
      profile.trainingDaysPerWeek < 1 ||
      profile.trainingDaysPerWeek > 7)
  ) {
    profile.trainingDaysPerWeek = undefined;
  }
  return profile;
}

/**
 * Valida y completa un estado leído de localStorage o de un respaldo importado.
 * Devuelve null si no tiene la forma mínima de Gymcito; rellena con valores por
 * defecto lo que falte para que ninguna pantalla se rompa con datos incompletos.
 */
function normalizeState(input: unknown): AppState | null {
  if (!input || typeof input !== 'object') return null;
  const parsed = input as Partial<AppState>;
  if (!Array.isArray(parsed.exercises) || !Array.isArray(parsed.routines)) return null;
  if (parsed.exercises.length === 0 || parsed.routines.length === 0) return null;

  // Fechas y horarios siempre como texto: las pantallas ordenan por ellos.
  const sessions = (Array.isArray(parsed.sessions) ? parsed.sessions : [])
    .filter((s) => isObject(s) && typeof s.id === 'string')
    .map((s) => {
      const startTime = typeof s.startTime === 'string' ? s.startTime : `${s.date ?? ''}T00:00:00.000Z`;
      return {
        ...s,
        startTime,
        date: typeof s.date === 'string' ? s.date : startTime.slice(0, 10),
        blocks: (Array.isArray(s.blocks) ? s.blocks : []).filter(isObject).map((b) => ({
          ...b,
          exerciseIds: Array.isArray(b.exerciseIds) ? b.exerciseIds : [],
          sets: (Array.isArray(b.sets) ? b.sets : []).filter(isObject).map((st) => ({
            ...st,
            weightKg: numberOrNull(st.weightKg),
            reps: numberOrNull(st.reps),
            durationSec: numberOrNull(st.durationSec),
            timestamp: typeof st.timestamp === 'string' ? st.timestamp : startTime,
          })),
        })),
        chatLog: (Array.isArray(s.chatLog) ? s.chatLog : [])
          .filter(isObject)
          .map((m) => (typeof m.timestamp === 'string' ? m : { ...m, timestamp: startTime })),
      };
    });

  const routines = parsed.routines.filter(isObject).map((r) => ({
    ...r,
    days: (Array.isArray(r.days) ? r.days : []).map((d) => ({
      ...d,
      exercises: Array.isArray(d.exercises) ? d.exercises : [],
    })),
  }));

  if (routines.length === 0) return null;

  const activeRoutineId = routines.some((r) => r.id === parsed.activeRoutineId)
    ? (parsed.activeRoutineId as string)
    : routines[0].id;

  const activeSessionId =
    typeof parsed.activeSessionId === 'string' &&
    sessions.some((s) => s.id === parsed.activeSessionId)
      ? parsed.activeSessionId
      : null;

  return {
    version: typeof parsed.version === 'number' ? parsed.version : INITIAL_APP_STATE.version,
    profile: normalizeProfile(parsed.profile),
    reference:
      parsed.reference && typeof parsed.reference === 'object'
        ? parsed.reference
        : INITIAL_APP_STATE.reference,
    exercises: parsed.exercises,
    routines,
    activeRoutineId,
    sessions,
    activeSessionId,
    measurements: (Array.isArray(parsed.measurements) ? parsed.measurements : []).filter(isObject).map((m) => ({
      ...m,
      date: typeof m.date === 'string' ? m.date : '',
      weightKg: numberOrNull(m.weightKg),
      conditions: m.conditions ?? {
        fasting: false,
        morning: false,
        afterBathroom: false,
        noWorkout: false,
      },
    })),
    proteinLogs: (Array.isArray(parsed.proteinLogs) ? parsed.proteinLogs : []).filter(isObject),
    creatineLogs: (Array.isArray(parsed.creatineLogs) ? parsed.creatineLogs : []).filter(isObject),
    tipsSeen: normalizeTipsSeen(parsed.tipsSeen),
  };
}

/**
 * Cuando los JSON de `src/data/json` traen cosas nuevas (SEED_VERSION más alto que el
 * guardado), suma los ejercicios, sesiones, mediciones y registros que falten por id,
 * sin tocar nada de lo que el usuario cargó o editó en su navegador.
 * TODO(backend): desaparece cuando los datos vivan en la base de Amplify.
 */
function mergeNewSeedData(stored: AppState): AppState {
  if (stored.version >= SEED_VERSION) return stored;
  const missing = <T extends { id: string }>(current: T[], seed: T[]) => {
    const ids = new Set(current.map((item) => item.id));
    return seed.filter((item) => !ids.has(item.id));
  };
  const proteinDates = new Set(stored.proteinLogs.map((p) => p.date));
  return {
    ...stored,
    version: SEED_VERSION,
    exercises: [...stored.exercises, ...missing(stored.exercises, INITIAL_APP_STATE.exercises)],
    sessions: [...stored.sessions, ...missing(stored.sessions, INITIAL_APP_STATE.sessions)].sort(
      (a, b) => b.startTime.localeCompare(a.startTime)
    ),
    measurements: [
      ...stored.measurements,
      ...missing(stored.measurements, INITIAL_APP_STATE.measurements),
    ].sort((a, b) => b.date.localeCompare(a.date)),
    proteinLogs: [
      ...stored.proteinLogs,
      ...INITIAL_APP_STATE.proteinLogs.filter((p) => !proteinDates.has(p.date)),
    ],
  };
}

/** Estado de afuera (navegador, nube, otra pestaña o respaldo), completo y con el catálogo al día. */
export function parseState(input: unknown): AppState | null {
  const normalized = normalizeState(input);
  return normalized && mergeNewSeedData(normalized);
}

function loadState(): AppState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_APP_STATE;
    const stored = parseState(JSON.parse(raw));
    if (stored) return stored;
  } catch {
    // sigue abajo
  }
  // Datos ilegibles: se apartan antes de arrancar de cero, para poder recuperarlos. Se mueven en
  // vez de copiarse: dos copias grandes podrían no entrar.
  try {
    if (raw) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem(`${STORAGE_KEY}_unreadable`, raw);
    }
  } catch {
    // sin acceso al almacenamiento
  }
  return INITIAL_APP_STATE;
}

/** Estados que vinieron de la nube o de otra pestaña: no son cambios hechos acá. */
const externalStates = new WeakSet<AppState>();
export const isExternalState = (state: AppState) => externalStates.has(state);

export function useGymStore() {
  const [state, setState] = useState<AppState>(loadState);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  /** Último estado que coincide con lo guardado en el navegador. */
  const storedRef = useRef(state);

  useEffect(() => {
    if (state === storedRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      storedRef.current = state;
      setStorageWarning(null);
    } catch {
      setStorageWarning(
        'El almacenamiento local está casi lleno (probablemente por fotos grandes). Exportá un respaldo JSON y eliminá fotos antiguas.'
      );
    }
  }, [state]);

  // Otra pestaña guardó algo: se toma, para que esta no lo pise después con su copia vieja.
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      // Acá hay algo que no se pudo guardar: no se descarta.
      if (stateRef.current !== storedRef.current) return;
      try {
        const next = parseState(JSON.parse(event.newValue));
        if (!next) return;
        externalStates.add(next);
        storedRef.current = next;
        stateRef.current = next;
        setState(next);
      } catch {
        // ilegible: se sigue con lo de esta pestaña
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const activeRoutine =
    state.routines.find((r) => r.id === state.activeRoutineId) ?? state.routines[0];

  const activeSession =
    state.activeSessionId
      ? state.sessions.find((s) => s.id === state.activeSessionId) ?? null
      : null;

  const setActiveRoutine = useCallback((routineId: string) => {
    setState((prev) => ({ ...prev, activeRoutineId: routineId }));
  }, []);

  const startSession = useCallback(
    (opts: {
      routineId?: string;
      routineDayId?: string;
      routineDayName: string;
      splitGroup: SplitGroup;
      ateBefore: boolean | null;
      wheyTiming: WheyTiming | null;
      /** Primer mensaje del chat, ya traducido por la pantalla. */
      intro?: { text: string; detail?: string };
    }) => {
      const nowIso = new Date().toISOString();
      const newSession: Session = {
        id: uid('ses'),
        date: getTodayISO(),
        routineId: opts.routineId,
        routineDayId: opts.routineDayId,
        routineDayName: opts.routineDayName,
        splitGroup: opts.splitGroup,
        startTime: nowIso,
        endTime: null,
        durationMin: null,
        exhaustion: null,
        sleepQuality: null,
        ateBefore: opts.ateBefore,
        wheyTiming: opts.wheyTiming,
        blocks: [],
        chatLog: [
          {
            id: uid('msg'),
            sender: 'app',
            text: opts.intro?.text ?? `Arrancamos ${opts.routineDayName}.`,
            detail:
              opts.intro?.detail ??
              'Elegí el primer ejercicio abajo. Todo queda guardado con horario automático.',
            timestamp: nowIso,
          },
        ],
      };

      setState((prev) => ({
        ...prev,
        sessions: [newSession, ...prev.sessions],
        activeSessionId: newSession.id,
      }));
      return newSession.id;
    },
    []
  );

  const appendChatMessage = useCallback(
    (sessionId: string, msg: Omit<ChatMessage, 'id' | 'timestamp'>) => {
      const fullMsg: ChatMessage = {
        ...msg,
        id: uid('msg'),
        timestamp: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId ? { ...s, chatLog: [...s.chatLog, fullMsg] } : s
        ),
      }));
    },
    []
  );

  const addBlockToSession = useCallback((sessionId: string, block: SessionBlock) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId ? { ...s, blocks: [...s.blocks, block] } : s
      ),
    }));
  }, []);

  const removeBlockFromSession = useCallback((sessionId: string, blockId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId
          ? { ...s, blocks: s.blocks.filter((b) => b.id !== blockId) }
          : s
      ),
    }));
  }, []);

  const appendSetToBlock = useCallback(
    (sessionId: string, blockId: string, set: LoggedSet, markCompleted = false) => {
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            blocks: s.blocks.map((b) => {
              if (b.id !== blockId) return b;
              return {
                ...b,
                sets: [...b.sets, set],
                completedAt: markCompleted ? new Date().toISOString() : b.completedAt,
              };
            }),
          };
        }),
      }));
    },
    []
  );

  /** `chatMessages`: cuántos mensajes de la bitácora se van con la serie. */
  const removeLastSetFromBlock = useCallback((sessionId: string, blockId: string, chatMessages = 1) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          blocks: s.blocks.map((b) => {
            if (b.id !== blockId || b.sets.length === 0) return b;
            return { ...b, sets: b.sets.slice(0, -1), completedAt: undefined };
          }),
          chatLog: s.chatLog.slice(0, Math.max(1, s.chatLog.length - chatMessages)),
        };
      }),
    }));
  }, []);

  const completeBlock = useCallback((sessionId: string, blockId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          blocks: s.blocks
            .filter((b) => b.id !== blockId || b.sets.length > 0)
            .map((b) =>
              b.id === blockId ? { ...b, completedAt: new Date().toISOString() } : b
            ),
        };
      }),
    }));
  }, []);

  const rateBlock = useCallback(
    (
      sessionId: string,
      blockId: string,
      rating: { effort: number | null; enjoyment: Enjoyment | null }
    ) => {
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id !== sessionId
            ? s
            : { ...s, blocks: s.blocks.map((b) => (b.id === blockId ? { ...b, ...rating } : b)) }
        ),
      }));
    },
    []
  );

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
  }, []);

  /** Corrige datos previos de una sesión (si comió antes, whey) sin cerrarla. */
  const updateSessionMeta = useCallback(
    (sessionId: string, patch: { ateBefore?: boolean | null; wheyTiming?: WheyTiming | null }) => {
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => (s.id === sessionId ? { ...s, ...patch } : s)),
      }));
    },
    []
  );

  const finishSession = useCallback(
    (
      sessionId: string,
      summary: {
        exhaustion: number | null;
        sleepQuality: number | null;
        ateBefore: boolean | null;
        wheyTiming: WheyTiming | null;
        notes?: string;
      }
    ) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        activeSessionId: prev.activeSessionId === sessionId ? null : prev.activeSessionId,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          const endIso = sessionEnd(s, nowIso);
          const mins = Math.max(
            1,
            Math.round((new Date(endIso).getTime() - new Date(s.startTime).getTime()) / 60000)
          );
          const cleanBlocks = s.blocks.filter((b) => b.sets.length > 0);
          return {
            ...s,
            blocks: cleanBlocks,
            endTime: endIso,
            durationMin: mins,
            exhaustion: summary.exhaustion,
            sleepQuality: summary.sleepQuality,
            ateBefore: summary.ateBefore,
            wheyTiming: summary.wheyTiming,
            notes: summary.notes ?? s.notes,
          };
        }),
      }));
    },
    []
  );

  const discardActiveSession = useCallback((sessionId: string) => {
    setState((prev) => ({
      ...prev,
      activeSessionId: null,
      sessions: prev.sessions.filter((s) => s.id !== sessionId),
    }));
  }, []);

  const updateLoggedSet = useCallback(
    (sessionId: string, setId: string, patch: Partial<LoggedSet>) => {
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            blocks: s.blocks.map((b) => ({
              ...b,
              sets: b.sets.map((st) => (st.id === setId ? { ...st, ...patch } : st)),
            })),
          };
        }),
      }));
    },
    []
  );

  /** Borra una serie cualquiera y renumera las que quedan de ese ejercicio en el bloque. */
  const removeLoggedSet = useCallback((sessionId: string, setId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const blocks = s.blocks.map((b) => {
          if (!b.sets.some((st) => st.id === setId)) return b;
          const counts = new Map<string, number>();
          const sets = b.sets
            .filter((st) => st.id !== setId)
            .map((st) => {
              const setNumber = (counts.get(st.exerciseId) ?? 0) + 1;
              counts.set(st.exerciseId, setNumber);
              return st.setNumber === setNumber ? st : { ...st, setNumber };
            });
          return { ...b, sets };
        });
        // En la sesión en curso el bloque vacío se conserva: se puede seguir cargando ahí.
        return { ...s, blocks: s.endTime ? blocks.filter((b) => b.sets.length > 0) : blocks };
      }),
    }));
  }, []);

  /**
   * Agrega una serie a un ejercicio de cualquier sesión (también ya terminada): va al último
   * bloque de ese ejercicio y, si no hay ninguno, a un bloque nuevo al final.
   */
  const addSetToSession = useCallback(
    (sessionId: string, exerciseId: string, set: Omit<LoggedSet, 'id' | 'setNumber'>): void => {
      const setId = uid('set');
      const blockId = uid('blk');
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          const target = [...s.blocks].reverse().find((b) => b.exerciseIds.includes(exerciseId));
          if (!target) {
            const block: SessionBlock = {
              id: blockId,
              order: Math.max(0, ...s.blocks.map((b) => b.order || 0)) + 1,
              mode: 'individual',
              exerciseIds: [exerciseId],
              sets: [{ ...set, id: setId, exerciseId, setNumber: 1 }],
              startedAt: set.timestamp,
              completedAt: set.timestamp,
            };
            return { ...s, blocks: [...s.blocks, block] };
          }
          const setNumber = target.sets.filter((st) => st.exerciseId === exerciseId).length + 1;
          const added: LoggedSet = {
            ...set,
            id: setId,
            exerciseId,
            setNumber,
            roundNumber: set.roundNumber ?? (target.mode === 'circuit' ? setNumber : undefined),
          };
          return {
            ...s,
            blocks: s.blocks.map((b) => (b === target ? { ...b, sets: [...b.sets, added] } : b)),
          };
        }),
      }));
    },
    []
  );

  const addExercise = useCallback((exercise: Omit<Exercise, 'id'>) => {
    const newEx: Exercise = { ...exercise, id: uid('ex') };
    setState((prev) => ({
      ...prev,
      exercises: [...prev.exercises, newEx],
    }));
    return newEx;
  }, []);

  const updateRoutineDay = useCallback(
    (routineId: string, dayId: string, updater: (day: RoutineDay) => RoutineDay) => {
      setState((prev) => ({
        ...prev,
        routines: prev.routines.map((r) => {
          if (r.id !== routineId) return r;
          return {
            ...r,
            days: r.days.map((d) => (d.id === dayId ? updater(d) : d)),
          };
        }),
      }));
    },
    []
  );

  const addDayToRoutine = useCallback(
    (routineId: string, name: string, splitGroup: SplitGroup) => {
      const newDayId = uid('day');
      setState((prev) => ({
        ...prev,
        routines: prev.routines.map((r) => {
          if (r.id !== routineId) return r;
          return {
            ...r,
            days: [
              ...r.days,
              {
                id: newDayId,
                name,
                splitGroup,
                order: r.days.length + 1,
                exercises: [],
              },
            ],
          };
        }),
      }));
      return newDayId;
    },
    []
  );

  const renameRoutineDay = useCallback(
    (routineId: string, dayId: string, name: string, splitGroup: SplitGroup) => {
      updateRoutineDay(routineId, dayId, (day) => ({ ...day, name, splitGroup }));
    },
    [updateRoutineDay]
  );

  const removeDayFromRoutine = useCallback((routineId: string, dayId: string) => {
    setState((prev) => ({
      ...prev,
      routines: prev.routines.map((r) => {
        if (r.id !== routineId || r.days.length <= 1) return r;
        return {
          ...r,
          days: r.days
            .filter((d) => d.id !== dayId)
            .map((d, idx) => ({ ...d, order: idx + 1 })),
        };
      }),
    }));
  }, []);

  const addExerciseToDay = useCallback(
    (routineId: string, dayId: string, planned: Omit<PlannedExercise, 'id'>) => {
      updateRoutineDay(routineId, dayId, (day) => ({
        ...day,
        exercises: [...day.exercises, { ...planned, id: uid('pe') }],
      }));
    },
    [updateRoutineDay]
  );

  const removeExerciseFromDay = useCallback(
    (routineId: string, dayId: string, plannedId: string) => {
      updateRoutineDay(routineId, dayId, (day) => ({
        ...day,
        exercises: day.exercises.filter((p) => p.id !== plannedId),
      }));
    },
    [updateRoutineDay]
  );

  const moveExerciseInDay = useCallback(
    (routineId: string, dayId: string, plannedId: string, direction: -1 | 1) => {
      updateRoutineDay(routineId, dayId, (day) => {
        const idx = day.exercises.findIndex((p) => p.id === plannedId);
        const nextIdx = idx + direction;
        if (idx < 0 || nextIdx < 0 || nextIdx >= day.exercises.length) return day;
        const copy = [...day.exercises];
        const [item] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, item);
        return { ...day, exercises: copy };
      });
    },
    [updateRoutineDay]
  );

  const updatePlannedExercise = useCallback(
    (
      routineId: string,
      dayId: string,
      plannedId: string,
      patch: Partial<PlannedExercise>
    ) => {
      updateRoutineDay(routineId, dayId, (day) => ({
        ...day,
        exercises: day.exercises.map((p) => (p.id === plannedId ? { ...p, ...patch } : p)),
      }));
    },
    [updateRoutineDay]
  );

  const addRoutine = useCallback((routine: Omit<Routine, 'id'>) => {
    const created: Routine = { ...routine, id: uid('rut') };
    setState((prev) => ({
      ...prev,
      routines: [...prev.routines, created],
      activeRoutineId: created.id,
    }));
  }, []);

  const addMeasurement = useCallback((measurement: Omit<BodyMeasurement, 'id'>) => {
    const created: BodyMeasurement = { ...measurement, id: uid('meas') };
    setState((prev) => {
      const { weightKg } = created;
      // El peso del perfil es el de la medición más reciente.
      const isLatest = !prev.measurements.some((m) => m.weightKg !== null && m.date > created.date);
      return {
        ...prev,
        measurements: [created, ...prev.measurements].sort((a, b) => b.date.localeCompare(a.date)),
        profile:
          weightKg !== null && weightKg >= 25 && weightKg <= 350 && isLatest && weightKg !== prev.profile.weightKg
            ? { ...prev.profile, weightKg }
            : prev.profile,
      };
    });
  }, []);

  const deleteMeasurement = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      measurements: prev.measurements.filter((m) => m.id !== id),
    }));
  }, []);

  /** Borra una foto sin tocar el resto de la medición; si no tenía nada más, se va entera. */
  const deleteMeasurementPhoto = useCallback((measurementId: string, photoId: string) => {
    setState((prev) => ({
      ...prev,
      measurements: prev.measurements.flatMap((m) => {
        if (m.id !== measurementId) return [m];
        const photos = (m.photos ?? []).filter((p) => p.id !== photoId);
        const { id: _id, date: _date, conditions: _conditions, photos: _photos, ...data } = m;
        const empty = Object.values(data).every((v) => v === null || v === undefined || v === '');
        if (photos.length === 0 && empty) return [];
        return [{ ...m, photos: photos.length > 0 ? photos : undefined }];
      }),
    }));
  }, []);

  const toggleProteinForDate = useCallback((date: string, reachedGoal: boolean) => {
    setState((prev) => {
      const exists = prev.proteinLogs.some((p) => p.date === date);
      const nextLogs = exists
        ? prev.proteinLogs.map((p) => (p.date === date ? { ...p, reachedGoal } : p))
        : [{ date, reachedGoal }, ...prev.proteinLogs];
      return { ...prev, proteinLogs: nextLogs };
    });
  }, []);

  const toggleCreatineForDate = useCallback((date: string, taken: boolean) => {
    setState((prev) => {
      const logs = prev.creatineLogs ?? [];
      const exists = logs.some((c) => c.date === date);
      const nextLogs = exists
        ? logs.map((c) => (c.date === date ? { ...c, taken } : c))
        : [{ date, taken }, ...logs];
      return { ...prev, creatineLogs: nextLogs };
    });
  }, []);

  /**
   * Anota el peso corporal de un día (hoy por defecto) en Cuerpo y en el perfil.
   * Si ese día ya tiene una medición, le actualiza el peso en vez de duplicarla.
   */
  const logBodyWeight = useCallback((weightKg: number, date: string = getTodayISO()) => {
    setState((prev) => {
      const existing = prev.measurements.find((m) => m.date === date);
      const measurements = existing
        ? prev.measurements.map((m) => (m.id === existing.id ? { ...m, weightKg } : m))
        : [
            {
              id: uid('meas'),
              date,
              weightKg,
              conditions: {
                fasting: false,
                morning: false,
                afterBathroom: false,
                noWorkout: false,
              },
            } satisfies BodyMeasurement,
            ...prev.measurements,
          ].sort((a, b) => b.date.localeCompare(a.date));
      return { ...prev, measurements, profile: { ...prev.profile, weightKg } };
    });
  }, []);

  /** Anota que hoy se mostró un "¿Sabías que…?" (cuenta para la regla de 2 veces / 30 días). */
  const markTipShown = useCallback((tipId: string, date: string = getTodayISO()) => {
    setState((prev) => ({ ...prev, tipsSeen: recordTipShown(prev.tipsSeen, tipId, date) }));
  }, []);

  const exportBackupJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gymcito-respaldo-${getTodayISO()}.json`;
    // Algunos navegadores (Firefox, Safari en iOS) necesitan el enlace en el documento
    // y que la URL siga viva un momento para que la descarga arranque.
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1000);
  }, [state]);

  const importBackupJson = useCallback((jsonText: string): { ok: boolean; error?: string } => {
    try {
      const normalized = parseState(JSON.parse(jsonText));
      if (!normalized) {
        return { ok: false, error: 'El archivo no tiene un formato válido de Gymcito.' };
      }
      setState(normalized);
      return { ok: true };
    } catch {
      return { ok: false, error: 'No se pudo leer el archivo JSON.' };
    }
  }, []);

  /**
   * Reemplaza todo el estado por el de la nube y devuelve el que quedó puesto (null si no tiene
   * forma válida). `basis` es el estado sobre el que se calculó: si justo entró un cambio
   * después, se combina en vez de perderse.
   */
  const replaceState = useCallback((next: AppState, basis: AppState): AppState | null => {
    const parsed = parseState(next);
    if (!parsed) return null;
    externalStates.add(parsed);
    setState((prev) => (prev === basis ? parsed : mergeStates(prev, parsed)));
    return parsed;
  }, []);

  const resetToSeed = useCallback(() => {
    setState(INITIAL_APP_STATE);
    try {
      sessionStorage.clear();
    } catch {
      // ignore
    }
  }, []);

  return {
    state,
    storageWarning,
    activeRoutine,
    activeSession,
    setActiveRoutine,
    startSession,
    appendChatMessage,
    addBlockToSession,
    removeBlockFromSession,
    appendSetToBlock,
    removeLastSetFromBlock,
    completeBlock,
    rateBlock,
    updateProfile,
    finishSession,
    discardActiveSession,
    updateLoggedSet,
    removeLoggedSet,
    addSetToSession,
    addExercise,
    addDayToRoutine,
    renameRoutineDay,
    removeDayFromRoutine,
    addExerciseToDay,
    removeExerciseFromDay,
    moveExerciseInDay,
    updatePlannedExercise,
    addRoutine,
    addMeasurement,
    deleteMeasurement,
    deleteMeasurementPhoto,
    toggleProteinForDate,
    toggleCreatineForDate,
    updateSessionMeta,
    logBodyWeight,
    markTipShown,
    exportBackupJson,
    importBackupJson,
    replaceState,
    resetToSeed,
  };
}

export type GymStore = ReturnType<typeof useGymStore>;
