import type { AppState, Session, SessionBlock } from '../types/gym';

/**
 * Combina el estado del dispositivo (con cambios que no llegaron a subir, por ejemplo sin señal
 * en el gimnasio) con el de la nube (que pudo cambiar desde otro dispositivo o desde un script),
 * para que ninguno pise al otro.
 *
 * Regla: no se pierde nada registrado. Sesiones, series, mediciones, ejercicios y registros
 * diarios se unen por id (o por fecha); si un mismo elemento está en los dos lados, gana la
 * versión del dispositivo pero se conservan las series que solo tenga la nube. Lo que no es una
 * lista de registros (perfil, rutinas, informe) se toma de la nube, salvo que se haya editado en el
 * dispositivo (`LocalChanges`). Lo borrado en el dispositivo tampoco vuelve.
 */

/** Qué se tocó en este dispositivo desde la última subida. */
export interface LocalChanges {
  profile: boolean;
  routines: boolean;
  /** ids de sesiones, bloques, series y mediciones borradas. */
  deleted: string[];
}

export const NO_CHANGES: LocalChanges = { profile: false, routines: false, deleted: [] };

function removedIds<T extends { id: string }>(prev: T[], next: T[], inner?: (p: T, n: T) => string[]): string[] {
  if (prev === next) return [];
  const byId = new Map(next.map((x) => [x.id, x]));
  return prev.flatMap((p) => {
    const n = byId.get(p.id);
    if (!n) return [p.id];
    return n === p || !inner ? [] : inner(p, n);
  });
}

/** Suma a lo pendiente lo que cambió entre dos estados. */
export function trackChanges(pending: LocalChanges, prev: AppState, next: AppState): LocalChanges {
  const deleted = [
    ...removedIds(prev.sessions, next.sessions, (p, n) =>
      removedIds(p.blocks, n.blocks, (pb, nb) => removedIds(pb.sets, nb.sets))
    ),
    ...removedIds(prev.measurements, next.measurements),
  ];
  return {
    profile: pending.profile || prev.profile !== next.profile,
    routines:
      pending.routines ||
      prev.routines !== next.routines ||
      prev.activeRoutineId !== next.activeRoutineId,
    deleted: deleted.length ? [...new Set([...pending.deleted, ...deleted])] : pending.deleted,
  };
}

function withoutDeleted(state: AppState, deleted: string[]): AppState {
  if (deleted.length === 0) return state;
  const gone = new Set(deleted);
  const keep = <T extends { id: string }>(x: T) => !gone.has(x.id);
  return {
    ...state,
    sessions: state.sessions.filter(keep).map((s) => ({
      ...s,
      blocks: s.blocks.filter(keep).map((b) => ({ ...b, sets: b.sets.filter(keep) })),
    })),
    measurements: state.measurements.filter(keep),
  };
}

function unionBy<T>(remote: T[] | undefined, local: T[] | undefined, key: (x: T) => string, pick: (r: T, l: T) => T): T[] {
  const out = new Map<string, T>();
  for (const r of remote ?? []) out.set(key(r), r);
  for (const l of local ?? []) {
    const k = key(l);
    const r = out.get(k);
    out.set(k, r === undefined ? l : pick(r, l));
  }
  return [...out.values()];
}

const preferLocal = <T,>(_r: T, l: T) => l;

function mergeBlock(r: SessionBlock, l: SessionBlock): SessionBlock {
  const sets = unionBy(r.sets, l.sets, (s) => s.id, preferLocal).sort(
    (a, b) => a.timestamp.localeCompare(b.timestamp) || a.setNumber - b.setNumber
  );
  return { ...r, ...l, sets };
}

function mergeSession(r: Session, l: Session): Session {
  const blocks = unionBy(r.blocks, l.blocks, (b) => b.id, mergeBlock).sort((a, b) => a.order - b.order);
  const chatLog = unionBy(r.chatLog, l.chatLog, (m) => m.id, preferLocal).sort((a, b) =>
    a.timestamp.localeCompare(b.timestamp)
  );
  return { ...r, ...l, endTime: l.endTime ?? r.endTime, blocks, chatLog };
}

export function mergeStates(
  local: AppState,
  cloud: AppState,
  changes: LocalChanges = NO_CHANGES
): AppState {
  const remote = withoutDeleted(cloud, changes.deleted);
  const sessions = unionBy(remote.sessions, local.sessions, (s) => s.id, mergeSession).sort((a, b) =>
    b.startTime.localeCompare(a.startTime)
  );
  const localActive = local.activeSessionId
    ? sessions.find((s) => s.id === local.activeSessionId && !s.endTime)
    : undefined;
  // Una sesión que ya se cerró en este dispositivo no vuelve a quedar en curso.
  const remoteActive = sessions.find((s) => s.id === remote.activeSessionId && !s.endTime);
  return {
    ...remote,
    ...(changes.profile ? { profile: local.profile } : {}),
    ...(changes.routines
      ? { routines: local.routines, activeRoutineId: local.activeRoutineId }
      : {}),
    exercises: unionBy(remote.exercises, local.exercises, (e) => e.id, (r) => r),
    sessions,
    activeSessionId: localActive?.id ?? remoteActive?.id ?? null,
    measurements: unionBy(remote.measurements, local.measurements, (m) => m.id, preferLocal).sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
    proteinLogs: unionBy(remote.proteinLogs, local.proteinLogs, (p) => p.date, preferLocal),
    creatineLogs: unionBy(remote.creatineLogs, local.creatineLogs, (c) => c.date, preferLocal),
    tipsSeen: { ...(remote.tipsSeen ?? {}), ...(local.tipsSeen ?? {}) },
  };
}
