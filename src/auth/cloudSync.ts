import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppState } from '../types/gym';
import { backend } from './backend';
import { isExternalState, parseState } from '../store/useGymStore';
import {
  combineChanges,
  mergeStates,
  NO_CHANGES,
  trackChanges,
  UNKNOWN_CHANGES,
  type LocalChanges,
} from './mergeState';

/**
 * Sincronización con la tabla `user_state` (un documento jsonb por usuario, con seguridad
 * por fila: cada usuario solo ve el suyo).
 *
 * - Si los datos del navegador ya son de esa cuenta, la app abre con ellos y sincroniza detrás.
 * - Al iniciar sesión: si la nube tiene datos, reemplazan a los del navegador. Si la cuenta es
 *   nueva, se sube lo que haya en este dispositivo (así no se pierde lo cargado sin cuenta).
 *   Si el dispositivo tenía cambios sin subir, se combinan con la nube (mergeState.ts) en vez
 *   de pisarla.
 * - Después, cada cambio se guarda en la nube un momento más tarde (debounce).
 * - Sin conexión (el gimnasio suele no tener señal) el cambio queda marcado como pendiente en
 *   localStorage y se sube cuando vuelve la red o al abrir la app.
 */

export type SyncStatus = 'idle' | 'loading' | 'saving' | 'saved' | 'offline' | 'error';

const PENDING_KEY = 'gymcito_sync_pending_v1';
const CHANGES_KEY = 'gymcito_sync_changes_v1';
const SAVE_DELAY_MS = 1500;

interface StateRow {
  state: AppState;
  revision: number;
}

async function fetchCloudState(userId: string): Promise<StateRow | null> {
  const { data, error } = await backend()
    .from('user_state')
    .select('state, revision')
    .eq('owner_id', userId)
    .maybeSingle();
  if (error) throw error;
  const row = data as { state: unknown; revision: number } | null;
  if (!row) return null;
  // Con forma inválida no se usa ni se pisa: queda como error y lo de este dispositivo sigue acá.
  const state = parseState(row.state);
  if (!state) throw new Error('user_state con forma inválida');
  return { state, revision: row.revision };
}

/**
 * Escribe el estado solo si la nube sigue en la revisión que este dispositivo conoce
 * (concurrencia optimista). Si otro dispositivo escribió antes, devuelve la fila nueva de la
 * nube para que el llamador la adopte en vez de pisarla.
 */
async function pushCloudState(
  userId: string,
  state: AppState,
  knownRevision: number
): Promise<{ ok: true; revision: number } | { ok: false; remote: StateRow }> {
  const next = knownRevision + 1;
  const updated_at = new Date().toISOString();
  if (knownRevision === 0) {
    const { error } = await backend()
      .from('user_state')
      .insert({ owner_id: userId, state, revision: next, updated_at });
    if (!error) return { ok: true, revision: next };
  } else {
    const { data, error } = await backend()
      .from('user_state')
      .update({ state, revision: next, updated_at })
      .eq('owner_id', userId)
      .eq('revision', knownRevision)
      .select('revision');
    if (error) throw error;
    if (Array.isArray(data) && data.length > 0) return { ok: true, revision: next };
  }
  // Conflicto: la nube cambió desde otro lado (u otra pestaña creó la fila).
  const remote = await fetchCloudState(userId);
  if (!remote) throw new Error('user_state no encontrado tras un conflicto');
  return { ok: false, remote };
}

/**
 * Lo pendiente de esta pestaña, además de anotarlo en localStorage: con el almacenamiento lleno
 * o bloqueado la nube es la única copia, y otra pestaña puede borrar la marca al subir lo suyo.
 */
const NOTHING_PENDING = { userId: null as string | null, changes: null as LocalChanges | null };
let pendingHere = NOTHING_PENDING;

function markPending(userId: string, changes: LocalChanges) {
  pendingHere = { userId, changes };
  writeKey(PENDING_KEY, userId);
  writeKey(CHANGES_KEY, JSON.stringify(changes));
}

function clearPending() {
  pendingHere = NOTHING_PENDING;
  writeKey(PENDING_KEY, null);
  writeKey(CHANGES_KEY, null);
}

const hasPending = (userId: string): boolean =>
  pendingHere.userId === userId || readKey(PENDING_KEY) === userId;

function readChanges(): LocalChanges {
  let stored: LocalChanges | null = null;
  try {
    const raw = JSON.parse(readKey(CHANGES_KEY) ?? 'null') as LocalChanges | null;
    if (raw && Array.isArray(raw.deleted)) stored = raw;
  } catch {
    // ilegible: como si no estuviera
  }
  const here = pendingHere.changes;
  if (stored && here) return combineChanges(stored, here);
  return stored ?? here ?? UNKNOWN_CHANGES;
}

/** De quién son los datos guardados en este navegador (para abrir la app sin esperar a la red). */
const OWNER_KEY = 'gymcito_local_owner_v1';
/** El usuario venía usando la app sin cuenta: lo que cargó se suma a la cuenta al entrar. */
const GUEST_MERGE_KEY = 'gymcito_guest_merge_v1';
const RETRY_MS = 30_000;

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

export const keepGuestDataOnSignIn = () => writeKey(GUEST_MERGE_KEY, '1');

/** Al cerrar sesión: los datos del navegador dejan de ser de esa cuenta. */
export function forgetLocalOwner() {
  writeKey(OWNER_KEY, null);
  clearPending();
}

export function useCloudSync(options: {
  userId: string | null;
  state: AppState;
  /** Reemplaza el estado local (calculado sobre `basis`) y devuelve el que quedó puesto. */
  replaceState: (state: AppState, basis: AppState) => AppState | null;
  /** Vuelve al estado de fábrica. */
  clearState: () => void;
}) {
  const { userId, state, replaceState, clearState } = options;
  const [status, setStatus] = useState<SyncStatus>('idle');
  /** La pantalla se puede mostrar. */
  const [ready, setReady] = useState(false);
  /** Ya se leyó la nube: recién ahí se guarda en ella. */
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const localIsMine = useMemo(() => userId !== null && readKey(OWNER_KEY) === userId, [userId]);
  const revisionRef = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const baselineRef = useRef(state);
  /** Último estado cuyos cambios ya se anotaron (efecto 2). */
  const seenRef = useRef(state);

  /** Lo pendiente hasta `current`, aunque el efecto que lo anota todavía no haya corrido. */
  const changesUpTo = (current: AppState): LocalChanges =>
    current === seenRef.current || isExternalState(current)
      ? readChanges()
      : trackChanges(readChanges(), seenRef.current, current);

  /** Sube el estado actual; ante un conflicto lo combina con el de la nube y reintenta. */
  const saveOnceRef = useRef<() => Promise<void>>(async () => undefined);
  saveOnceRef.current = async () => {
    if (!userId) return;
    setStatus('saving');
    const start = stateRef.current;
    let toSave = start;
    let merged = false;
    let result = await pushCloudState(userId, toSave, revisionRef.current);
    // Conflicto: la nube cambió desde otro lado. Se combinan los dos estados y se reintenta,
    // así no se pierden ni las series de este dispositivo ni lo que se cargó en otro.
    for (let i = 0; !result.ok && i < 3; i++) {
      toSave = mergeStates(toSave, result.remote.state, changesUpTo(start));
      merged = true;
      revisionRef.current = result.remote.revision;
      result = await pushCloudState(userId, toSave, revisionRef.current);
    }
    if (!result.ok) throw new Error('user_state cambió varias veces seguidas; se reintenta después');
    if (userIdRef.current !== userId) return; // se cerró la sesión mientras subía
    revisionRef.current = result.revision;
    writeKey(OWNER_KEY, userId);
    const latest = stateRef.current;
    // Si se cargó algo mientras subía, sigue pendiente hasta el próximo guardado.
    if (latest === start) clearPending();
    if (merged) {
      const next = latest === start ? toSave : mergeStates(latest, toSave, changesUpTo(latest));
      stateRef.current = replaceState(next, latest) ?? latest;
    }
    setStatus('saved');
  };

  /** De a un guardado por vez: dos a la vez chocarían entre sí y harían volver series borradas. */
  const inFlight = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const save = useCallback((): Promise<void> => {
    if (inFlight.current) {
      again.current = true;
      return inFlight.current;
    }
    const run = (async () => {
      do {
        again.current = false;
        await saveOnceRef.current();
      } while (again.current);
    })().finally(() => {
      inFlight.current = null;
    });
    inFlight.current = run;
    return run;
  }, []);

  // 1) Carga inicial al iniciar sesión (y reintento si falló).
  useEffect(() => {
    setLoaded(false);
    if (!userId) {
      pendingHere = NOTHING_PENDING;
      setReady(false);
      setStatus('idle');
      return;
    }
    let cancelled = false;
    let retryTimer: number | undefined;
    baselineRef.current = stateRef.current;
    setStatus('loading');
    (async () => {
      try {
        const row = await fetchCloudState(userId);
        if (cancelled) return;
        // Este navegador tiene datos de otra cuenta (se venció su sesión): no pasan a esta.
        const owner = readKey(OWNER_KEY);
        const foreign = owner !== null && owner !== userId;
        if (foreign) forgetLocalOwner();
        const guestData = readKey(GUEST_MERGE_KEY) === '1';
        const pending = hasPending(userId);
        const local = stateRef.current;
        const dirty = !foreign && (pending || guestData || local !== baselineRef.current);
        if (row && !dirty) {
          revisionRef.current = row.revision;
          stateRef.current = replaceState(row.state, local) ?? local;
        } else if (row) {
          // Cambios que todavía no subieron (sin señal o sin cuenta): se combinan con la nube.
          // Lo cargado sin cuenta no quedó anotado: ahí gana siempre el dispositivo.
          const known = changesUpTo(local);
          const changes = pending && !guestData ? known : { ...known, edited: undefined };
          const next = mergeStates(local, row.state, changes);
          revisionRef.current = row.revision;
          markPending(userId, changes);
          stateRef.current = replaceState(next, local) ?? local;
          await save();
        } else if (foreign) {
          revisionRef.current = 0;
          clearState();
          markPending(userId, UNKNOWN_CHANGES); // se sube con el guardado de siempre, ya con el estado limpio
        } else {
          // Cuenta nueva: se sube lo que haya en este dispositivo.
          revisionRef.current = 0;
          await save();
        }
        if (cancelled) return;
        writeKey(OWNER_KEY, userId);
        writeKey(GUEST_MERGE_KEY, null);
        setStatus('saved');
        setLoaded(true);
      } catch {
        if (cancelled) return;
        setStatus(navigator.onLine ? 'error' : 'offline');
        retryTimer = window.setTimeout(() => setAttempt((a) => a + 1), RETRY_MS);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(retryTimer);
    };
  }, [userId, replaceState, clearState, save, attempt]);

  // 2) Guardado con debounce en cada cambio.
  useEffect(() => {
    const seen = seenRef.current;
    seenRef.current = state;
    if (!userId) return;
    // Lo que vino de la nube o de otra pestaña no se anota: ya está subido o lo sube la otra.
    if (state !== seen && !isExternalState(state)) {
      markPending(userId, trackChanges(hasPending(userId) ? readChanges() : NO_CHANGES, seen, state));
    }
    // Sin haber leído la nube el cambio queda anotado y se combina al leerla.
    if (!loaded || pendingHere.userId !== userId) return;
    const timer = window.setTimeout(() => {
      save().catch(() => setStatus(navigator.onLine ? 'error' : 'offline'));
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [state, userId, loaded, save]);

  // 3) Al volver la red o la app a primer plano: sube lo pendiente o trae lo nuevo. Al salir de
  //    la app sube enseguida, sin esperar el debounce.
  useEffect(() => {
    if (!userId) return;
    let lastPull = Date.now();
    const push = () =>
      save().catch(() => setStatus(navigator.onLine ? 'error' : 'offline'));
    const pull = async () => {
      if (Date.now() - lastPull < RETRY_MS || inFlight.current) return;
      lastPull = Date.now();
      const before = stateRef.current;
      try {
        const row = await fetchCloudState(userId);
        const untouched = stateRef.current === before && !hasPending(userId) && !inFlight.current;
        if (row && untouched && userIdRef.current === userId && row.revision > revisionRef.current) {
          revisionRef.current = row.revision;
          stateRef.current = replaceState(row.state, before) ?? before;
        }
      } catch {
        // Sin red: se prueba la próxima vez.
      }
    };
    const resume = () => {
      if (!loaded) setAttempt((a) => a + 1);
      else if (hasPending(userId)) void push();
      else void pull();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') resume();
      else if (loaded && hasPending(userId)) void push();
    };
    // Si un guardado falló con red (corte breve), se reintenta solo.
    const timer = window.setInterval(() => {
      if (loaded && hasPending(userId) && !inFlight.current && navigator.onLine) void push();
    }, RETRY_MS);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [userId, loaded, replaceState, save]);

  /** Sube lo pendiente ahora. true si no quedó nada sin subir. */
  const flush = useCallback(async (): Promise<boolean> => {
    if (!userId || !hasPending(userId)) return true;
    if (!loaded) return false;
    try {
      await Promise.race([
        save(),
        new Promise((_, reject) => window.setTimeout(() => reject(new Error('timeout')), 8000)),
      ]);
    } catch {
      // se informa abajo
    }
    return !hasPending(userId);
  }, [userId, loaded, save]);

  return { status, ready: ready || localIsMine, flush };
}
