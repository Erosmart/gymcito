import { useEffect, useRef, useState } from 'react';
import type { AppState } from '../types/gym';
import { backend } from './backend';
import { mergeStates } from './mergeState';

/**
 * Sincronización con la tabla `user_state` (un documento jsonb por usuario, con seguridad
 * por fila: cada usuario solo ve el suyo).
 *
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
  return (data as StateRow | null) ?? null;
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

function markPending(userId: string | null) {
  try {
    if (userId) localStorage.setItem(PENDING_KEY, userId);
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
}

function hasPending(userId: string): boolean {
  try {
    return localStorage.getItem(PENDING_KEY) === userId;
  } catch {
    return false;
  }
}

export function useCloudSync(options: {
  userId: string | null;
  state: AppState;
  /** Reemplaza el estado local por el de la nube (ya validado por el store). */
  replaceState: (state: AppState) => void;
}) {
  const { userId, state, replaceState } = options;
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [ready, setReady] = useState(false);
  const revisionRef = useRef(0);
  const skipNextSave = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  /** Sube el estado actual; ante un conflicto lo combina con el de la nube y reintenta. */
  const saveRef = useRef<() => Promise<void>>(async () => undefined);
  saveRef.current = async () => {
    if (!userId) return;
    setStatus('saving');
    const start = stateRef.current;
    let toSave = start;
    let merged = false;
    let result = await pushCloudState(userId, toSave, revisionRef.current);
    // Conflicto: la nube cambió desde otro lado. Se combinan los dos estados y se reintenta,
    // así no se pierden ni las series de este dispositivo ni lo que se cargó en otro.
    for (let attempt = 0; !result.ok && attempt < 3; attempt++) {
      toSave = mergeStates(toSave, result.remote.state);
      merged = true;
      revisionRef.current = result.remote.revision;
      result = await pushCloudState(userId, toSave, revisionRef.current);
    }
    if (!result.ok) throw new Error('user_state cambió varias veces seguidas; se reintenta después');
    markPending(null);
    revisionRef.current = result.revision;
    if (merged) {
      // Lo que llegó de la nube se suma a la pantalla, sin perder lo que se cargó mientras tanto.
      const latest = stateRef.current;
      const next = latest === start ? toSave : mergeStates(latest, toSave);
      skipNextSave.current = next === toSave;
      replaceState(next);
    }
    setStatus('saved');
  };
  const save = () => saveRef.current();

  // 1) Carga inicial al iniciar sesión.
  useEffect(() => {
    setReady(false);
    if (!userId) {
      setStatus('idle');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    (async () => {
      try {
        const row = await fetchCloudState(userId);
        if (cancelled) return;
        if (row && !hasPending(userId)) {
          revisionRef.current = row.revision;
          skipNextSave.current = true;
          replaceState(row.state);
        } else if (row) {
          // Cambios hechos sin conexión que todavía no subieron: se combinan con la nube.
          const merged = mergeStates(stateRef.current, row.state);
          revisionRef.current = row.revision;
          stateRef.current = merged;
          skipNextSave.current = true;
          replaceState(merged);
          await save();
        } else {
          // Cuenta nueva: se sube lo que haya en este dispositivo.
          revisionRef.current = 0;
          await save();
        }
        setStatus('saved');
      } catch {
        if (!cancelled) setStatus(navigator.onLine ? 'error' : 'offline');
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, replaceState]);

  // 2) Guardado con debounce en cada cambio.
  useEffect(() => {
    if (!userId || !ready) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    markPending(userId);
    const timer = window.setTimeout(async () => {
      try {
        await save();
      } catch {
        setStatus(navigator.onLine ? 'error' : 'offline');
      }
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [state, userId, ready]);

  // 3) Reintento al volver la conexión.
  useEffect(() => {
    if (!userId) return;
    const retry = async () => {
      if (!hasPending(userId)) return;
      try {
        await save();
      } catch {
        setStatus('error');
      }
    };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [userId]);

  return { status, ready };
}
