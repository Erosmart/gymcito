import type { AppState, Session, SessionBlock } from '../types/gym';

/**
 * Combina el estado del dispositivo (con cambios que no llegaron a subir, por ejemplo sin señal
 * en el gimnasio) con el de la nube (que pudo cambiar desde otro dispositivo o desde un script),
 * para que ninguno pise al otro.
 *
 * Regla: no se pierde nada registrado. Sesiones, series, mediciones, ejercicios y registros
 * diarios se unen por id (o por fecha); si un mismo elemento está en los dos lados, gana la
 * versión del dispositivo solo si se tocó acá (si no, una copia vieja desharía lo corregido en
 * otro lado) y se conservan las series que solo tenga la nube. Lo que no es una
 * lista de registros (perfil, rutinas, informe) se toma de la nube, salvo que se haya editado en el
 * dispositivo (`LocalChanges`). Lo borrado en el dispositivo tampoco vuelve.
 */

/** Qué se tocó en este dispositivo desde la última subida. */
export interface LocalChanges {
  profile: boolean;
  routines: boolean;
  /** ids de sesiones, bloques, series y mediciones borradas. */
  deleted: string[];
  /** ids de lo creado o editado. Sin el dato no se sabe qué se tocó: gana el dispositivo. */
  edited?: string[];
}

export const NO_CHANGES: LocalChanges = { profile: false, routines: false, deleted: [], edited: [] };
/** Hay cambios sin subir pero no quedó anotado cuáles. */
export const UNKNOWN_CHANGES: LocalChanges = { profile: false, routines: false, deleted: [] };

const union = (a: string[], b: string[]) => (b.length ? [...new Set([...a, ...b])] : a);

/** Junta dos listas de cambios (la guardada y la de esta pestaña). */
export function combineChanges(a: LocalChanges, b: LocalChanges): LocalChanges {
  return {
    profile: a.profile || b.profile,
    routines: a.routines || b.routines,
    deleted: union(a.deleted, b.deleted),
    edited: a.edited && b.edited ? union(a.edited, b.edited) : undefined,
  };
}

function removedIds<T extends { id: string }>(
  prev: T[],
  next: T[],
  inner?: (p: T, n: T) => string[],
  /** ids de lo que tenía adentro algo que se borró entero. */
  contents?: (p: T) => string[]
): string[] {
  if (prev === next) return [];
  const byId = new Map(next.map((x) => [x.id, x]));
  return prev.flatMap((p) => {
    const n = byId.get(p.id);
    if (!n) return [p.id, ...(contents?.(p) ?? [])];
    return n === p || !inner ? [] : inner(p, n);
  });
}

/** ¿Cambió algún campo propio? (`skip`: las listas de adentro, que se miran aparte). */
function differs(a: object, b: object, skip: string[]): boolean {
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  return [...Object.keys(x), ...Object.keys(y)].some((k) => !skip.includes(k) && x[k] !== y[k]);
}

/** ids de lo nuevo o editado entre dos listas; `inner` mira adentro de cada elemento. */
function touchedIds<T extends { id: string }>(
  prev: T[],
  next: T[],
  skip: string[],
  inner?: (p: T | undefined, n: T) => string[]
): string[] {
  if (prev === next) return [];
  const byId = new Map(prev.map((x) => [x.id, x]));
  return next.flatMap((n) => {
    const p = byId.get(n.id);
    if (p === n) return [];
    return [...(!p || differs(p, n, skip) ? [n.id] : []), ...(inner?.(p, n) ?? [])];
  });
}

/** Suma a lo pendiente lo que cambió entre dos estados. */
export function trackChanges(pending: LocalChanges, prev: AppState, next: AppState): LocalChanges {
  const deleted = [
    ...removedIds(prev.sessions, next.sessions, (p, n) =>
      removedIds(
        p.blocks,
        n.blocks,
        (pb, nb) => removedIds(pb.sets, nb.sets),
        (pb) => pb.sets.map((st) => st.id)
      )
    ),
    ...removedIds(prev.measurements, next.measurements),
  ];
  const edited = [
    ...touchedIds(prev.sessions, next.sessions, ['blocks', 'chatLog'], (p, n) =>
      touchedIds(p?.blocks ?? [], n.blocks, ['sets'], (pb, nb) =>
        touchedIds(pb?.sets ?? [], nb.sets, [])
      )
    ),
    ...touchedIds(prev.measurements, next.measurements, []),
  ];
  return {
    profile: pending.profile || prev.profile !== next.profile,
    routines:
      pending.routines ||
      prev.routines !== next.routines ||
      prev.activeRoutineId !== next.activeRoutineId,
    deleted: union(pending.deleted, deleted),
    edited: pending.edited && union(pending.edited, edited),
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
      // Un bloque borrado acá se conserva si desde otro lado le agregaron una serie.
      blocks: s.blocks
        .map((b) => ({ ...b, sets: b.sets.filter(keep) }))
        .filter((b) => keep(b) || b.sets.length > 0),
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

type IsMine = (id: string) => boolean;

function mergeBlock(r: SessionBlock, l: SessionBlock, isMine: IsMine): SessionBlock {
  const counts = new Map<string, number>();
  const sets = unionBy(r.sets, l.sets, (s) => s.id, (rs, ls) => (isMine(ls.id) ? ls : rs))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.setNumber - b.setNumber)
    // Dos dispositivos pudieron cargar los dos una "serie 3": se numeran de nuevo.
    .map((s) => {
      const setNumber = (counts.get(s.exerciseId) ?? 0) + 1;
      counts.set(s.exerciseId, setNumber);
      return s.setNumber === setNumber ? s : { ...s, setNumber };
    });
  return { ...(isMine(l.id) ? { ...r, ...l } : { ...l, ...r }), sets };
}

function mergeSession(r: Session, l: Session, isMine: IsMine): Session {
  const blocks = unionBy(r.blocks, l.blocks, (b) => b.id, (rb, lb) => mergeBlock(rb, lb, isMine)).sort(
    (a, b) => a.order - b.order
  );
  const chatLog = unionBy(r.chatLog, l.chatLog, (m) => m.id, preferLocal).sort((a, b) =>
    a.timestamp.localeCompare(b.timestamp)
  );
  // Si ya se terminó en otro lado, valen los datos del cierre.
  const useLocal = isMine(l.id) && (l.endTime !== null || r.endTime === null);
  return {
    ...(useLocal ? { ...r, ...l } : { ...l, ...r }),
    endTime: l.endTime ?? r.endTime,
    blocks,
    chatLog,
  };
}

export function mergeStates(
  local: AppState,
  cloud: AppState,
  changes: LocalChanges = UNKNOWN_CHANGES
): AppState {
  const remote = withoutDeleted(cloud, changes.deleted);
  const edited = changes.edited && new Set(changes.edited);
  const isMine: IsMine = (id) => !edited || edited.has(id);
  const sessions = unionBy(remote.sessions, local.sessions, (s) => s.id, (r, l) =>
    mergeSession(r, l, isMine)
  ).sort((a, b) => b.startTime.localeCompare(a.startTime));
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
    measurements: unionBy(remote.measurements, local.measurements, (m) => m.id, (r, l) =>
      isMine(l.id) ? l : r
    ).sort((a, b) => b.date.localeCompare(a.date)),
    proteinLogs: unionBy(remote.proteinLogs, local.proteinLogs, (p) => p.date, preferLocal),
    creatineLogs: unionBy(remote.creatineLogs, local.creatineLogs, (c) => c.date, preferLocal),
    tipsSeen: { ...(remote.tipsSeen ?? {}), ...(local.tipsSeen ?? {}) },
  };
}
