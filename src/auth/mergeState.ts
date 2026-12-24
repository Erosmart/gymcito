import type { AppState, Session, SessionBlock } from '../types/gym';

/**
 * Combina el estado del dispositivo (con cambios que no llegaron a subir, por ejemplo sin señal
 * en el gimnasio) con el de la nube (que pudo cambiar desde otro dispositivo o desde un script),
 * para que ninguno pise al otro.
 *
 * Regla: no se pierde nada registrado. Sesiones, series, mediciones, ejercicios y registros
 * diarios se unen por id (o por fecha); si un mismo elemento está en los dos lados, gana la
 * versión del dispositivo pero se conservan las series que solo tenga la nube. Lo que no es una
 * lista de registros (perfil, rutinas, informe) se toma de la nube, salvo que el dispositivo
 * tenga una sesión en curso.
 *
 * Contra: algo borrado sin conexión puede volver si la nube todavía lo tenía. Es preferible a
 * perder un entrenamiento.
 */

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

export function mergeStates(local: AppState, remote: AppState): AppState {
  const sessions = unionBy(remote.sessions, local.sessions, (s) => s.id, mergeSession).sort((a, b) =>
    b.startTime.localeCompare(a.startTime)
  );
  const localActive = local.activeSessionId
    ? sessions.find((s) => s.id === local.activeSessionId && !s.endTime)
    : undefined;
  return {
    ...remote,
    exercises: unionBy(remote.exercises, local.exercises, (e) => e.id, (r) => r),
    sessions,
    activeSessionId: localActive ? localActive.id : remote.activeSessionId,
    measurements: unionBy(remote.measurements, local.measurements, (m) => m.id, preferLocal).sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
    proteinLogs: unionBy(remote.proteinLogs, local.proteinLogs, (p) => p.date, preferLocal),
    creatineLogs: unionBy(remote.creatineLogs, local.creatineLogs, (c) => c.date, preferLocal),
    tipsSeen: { ...(remote.tipsSeen ?? {}), ...(local.tipsSeen ?? {}) },
  };
}
