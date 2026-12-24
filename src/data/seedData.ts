/**
 * Datos iniciales de la app.
 *
 * Los datos viven como JSON en `src/data/json/` (una "tabla" por archivo) para que
 * después se puedan pasar tal cual a la base de datos de Amplify (Postgres):
 * ver docs/03-BACKEND-AMPLIFY.md. Este archivo solo los tipa y los arma en un AppState.
 */
import type {
  AppState,
  BodyMeasurement,
  DailyProteinLog,
  Exercise,
  ReferenceData,
  Routine,
  Session,
  UserProfile,
} from '../types/gym';
import exercisesJson from './json/exercises.json';
import demoMeasurementsJson from './json/measurements.json';
import demoProfileJson from './json/profile.json';
import demoProteinLogsJson from './json/proteinLogs.json';
import demoReferenceJson from './json/reference.json';
import routinesJson from './json/routines.json';
import demoSessionsJson from './json/sessions.json';

/**
 * Datos personales: el repo público trae datos de demo en `./json/`. Si existe la carpeta
 * `private/data/` (ignorada por git y por `.amplifyignore`), sus JSON reemplazan a los de demo.
 * Así los datos reales solo existen en la máquina del dueño hasta que se carguen a su cuenta.
 */
const privateFiles = import.meta.glob<{ default: unknown }>('../../private/data/*.json', {
  eager: true,
});
function privateOr<T>(name: string, fallback: T): T {
  const mod = privateFiles[`../../private/data/${name}.json`];
  return (mod ? mod.default : fallback) as T;
}
export const HAS_PRIVATE_DATA = Object.keys(privateFiles).length > 0;

const profileJson = privateOr('profile', demoProfileJson);
const referenceJson = privateOr('reference', demoReferenceJson);
const measurementsJson = privateOr<unknown>('measurements', demoMeasurementsJson);
const sessionsJson = privateOr<unknown>('sessions', demoSessionsJson);
const proteinLogsJson = privateOr<unknown>('proteinLogs', demoProteinLogsJson);

/** Subir este número cada vez que se agregan sesiones o ejercicios a los JSON:
 *  el store fusiona lo nuevo con lo que el usuario ya tiene guardado en su navegador. */
export const SEED_VERSION = 3;

export const MEASUREMENT_PROTOCOL = demoReferenceJson.measurementProtocol;
export const DEMO_REFERENCE: ReferenceData = { ...(demoReferenceJson as unknown as ReferenceData), isDemo: true };
const SEED_REFERENCE: ReferenceData = HAS_PRIVATE_DATA
  ? { ...(referenceJson as unknown as ReferenceData), isDemo: false }
  : DEMO_REFERENCE;

export const SEED_EXERCISES = exercisesJson as unknown as Exercise[];
export const SEED_ROUTINES = routinesJson as unknown as Routine[];
export const SEED_SESSIONS = sessionsJson as unknown as Session[];
export const SEED_MEASUREMENTS = measurementsJson as unknown as BodyMeasurement[];

export const INITIAL_APP_STATE: AppState = {
  version: SEED_VERSION,
  profile: profileJson as unknown as UserProfile,
  reference: SEED_REFERENCE,
  exercises: SEED_EXERCISES,
  routines: SEED_ROUTINES,
  activeRoutineId: 'rutina-propuesta',
  sessions: SEED_SESSIONS,
  activeSessionId: null,
  measurements: SEED_MEASUREMENTS,
  proteinLogs: proteinLogsJson as unknown as DailyProteinLog[],
};
