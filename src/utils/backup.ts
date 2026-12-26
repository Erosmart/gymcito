import { APP_COPY } from '../i18n/appCopy';
import type { GymStore } from '../store/useGymStore';
import type { AppLanguage } from '../types/gym';

const hasText = (item: unknown, keys: string[]) =>
  item !== null &&
  typeof item === 'object' &&
  keys.every((k) => typeof (item as Record<string, unknown>)[k] === 'string');

/** Cuenta lo que trae un respaldo, o null si le falta algo sin lo que las pantallas no abren. */
function readBackup(input: unknown): { sessions: number; measurements: number } | null {
  if (!input || typeof input !== 'object') return null;
  const { exercises, routines, sessions = [], measurements = [] } = input as Record<string, unknown>;
  if (![exercises, routines, sessions, measurements].every(Array.isArray)) return null;
  const list = (value: unknown) => value as unknown[];
  if (list(exercises).length === 0 || list(routines).length === 0) return null;
  const valid =
    list(exercises).every((e) => hasText(e, ['id', 'name', 'primaryMuscle'])) &&
    list(sessions).every((s) => hasText(s, ['id', 'date', 'startTime'])) &&
    list(measurements).every((m) => hasText(m, ['id', 'date']));
  return valid
    ? { sessions: list(sessions).length, measurements: list(measurements).length }
    : null;
}

/**
 * Importa un respaldo JSON (Progreso y Perfil). Primero revisa el archivo y después pregunta,
 * porque reemplaza todo lo cargado. Devuelve null si se cancela.
 */
export async function importBackupFile(
  file: File,
  store: GymStore,
  language: AppLanguage
): Promise<{ ok: boolean; message: string } | null> {
  const t = APP_COPY[language].backup;
  try {
    const text = await file.text();
    const found = readBackup(JSON.parse(text));
    if (found) {
      const { sessions, measurements } = store.state;
      const question = t.importConfirm(
        t.contents(found.sessions, found.measurements),
        t.contents(sessions.length, measurements.length)
      );
      if (!window.confirm(question)) return null;
      if (store.importBackupJson(text).ok) return { ok: true, message: t.restored };
    }
  } catch {
    // archivo ilegible: mismo aviso
  }
  return { ok: false, message: t.importError };
}
