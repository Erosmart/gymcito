import type { GymStore } from '../store/useGymStore';
import type { AppLanguage, UserProfile } from '../types/gym';
import { computeProteinRange } from '../utils/calculations';
import { STUDY_COPY } from './copy';
import { studyToMeasurement, type StudyResult } from './studyApi';

/**
 * Guarda un estudio ya revisado con las acciones del store: una medición nueva en Cuerpo y, en el
 * perfil, la talla y (si el estudio es la medición más reciente) el peso y la meta de proteína.
 */
export function saveStudy(store: GymStore, study: StudyResult, language: AppLanguage) {
  const measurement = studyToMeasurement(study, STUDY_COPY[language].measurement);
  store.addMeasurement(measurement);

  const patch: Partial<UserProfile> = {};
  if (study.heightCm != null && study.heightCm >= 120 && study.heightCm <= 230) {
    patch.heightCm = study.heightCm;
    patch.heightToConfirm = false;
  }
  const latestDate = store.state.measurements.find((m) => m.weightKg != null)?.date ?? '';
  if (
    study.weightKg != null &&
    study.weightKg >= 30 &&
    study.weightKg <= 250 &&
    measurement.date >= latestDate
  ) {
    patch.weightKg = study.weightKg;
    const protein = computeProteinRange(study.weightKg);
    patch.proteinGoalMin = protein.min;
    patch.proteinGoalMax = protein.max;
  }
  if (Object.keys(patch).length > 0) store.updateProfile(patch);
}
