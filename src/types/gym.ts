export type MuscleGroup =
  | 'pecho'
  | 'espalda'
  | 'hombros'
  | 'biceps'
  | 'triceps'
  | 'antebrazo'
  | 'cuadriceps'
  | 'isquios'
  | 'gluteos'
  | 'pantorrillas'
  | 'aductores'
  | 'abductores'
  | 'core';

export type MeasureType = 'reps' | 'reps_per_side' | 'time';

export type EquipmentType =
  | 'maquina'
  | 'mancuernas'
  | 'barra'
  | 'polea'
  | 'peso_corporal'
  | 'smith'
  | 'banco';

export type SplitGroup = 'upper' | 'lower' | 'full';

export type RirOption = '3+' | '2' | '1' | '0' | 'fail';

export type FatigueType = 'none' | 'strength' | 'breath' | 'burn' | 'pain';

export type WheyTiming = 'antes' | 'despues' | 'ambos' | 'no';

export type BlockMode = 'individual' | 'circuit';

/** ¿Te gustó el ejercicio? Se pregunta al cerrar cada bloque. */
export type Enjoyment = 'liked' | 'neutral' | 'disliked';

export type AppLanguage = 'es' | 'en';

/** Objetivo de entrenamiento que se pide en el onboarding y se edita en Perfil. */
export type TrainingGoal = 'gain_muscle' | 'lose_fat' | 'strength' | 'health' | 'maintain';

/** Experiencia previa que se pide en el onboarding. */
export type TrainingExperience = 'training' | 'beginner' | 'returning';

/** Dolores o lesiones que el usuario marca en el onboarding (o en Perfil). */
export type InjuryArea = 'rodilla' | 'hombro' | 'espalda_baja' | 'cuello' | 'muneca' | 'otra';

/** División del entrenamiento elegida en la recomendación del onboarding. */
export type SplitPreference = 'full_body' | 'upper_lower' | 'ul_ppl' | 'ppl';

/** Cómo respondió el paso de medidas del onboarding. */
export type MeasuresChoice = 'study' | 'manual' | 'later';

/** Pasos del onboarding, en orden. */
export type OnboardingStepId = 'experience' | 'days' | 'goal' | 'injuries' | 'measures' | 'split';

export interface Exercise {
  id: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: EquipmentType;
  measureType: MeasureType;
  replacementIds: string[];
  defaultRestSec: number;
  defaultRepMin?: number;
  defaultRepMax?: number;
  defaultTimeSec?: number;
  notes?: string;
}

export interface PlannedExercise {
  id: string;
  exerciseId: string;
  sets: number;
  repMin?: number;
  repMax?: number;
  targetTimeSec?: number;
  restSec: number;
  notes?: string;
}

export interface RoutineDay {
  id: string;
  name: string;
  splitGroup: SplitGroup;
  order: number;
  exercises: PlannedExercise[];
}

export interface Routine {
  id: string;
  name: string;
  description: string;
  startDate: string;
  endDate?: string;
  days: RoutineDay[];
}

export interface LoggedSet {
  id: string;
  exerciseId: string;
  setNumber: number;
  roundNumber?: number;
  weightKg: number | null;
  reps: number | null;
  durationSec: number | null;
  rir: RirOption | null;
  fatigue: FatigueType | null;
  note?: string;
  timestamp: string;
  toConfirm: boolean;
  toConfirmReason?: string;
}

export interface SessionBlock {
  id: string;
  order: number;
  mode: BlockMode;
  rounds?: number;
  exerciseIds: string[];
  sets: LoggedSet[];
  startedAt: string;
  completedAt?: string;
  /** Escala de esfuerzo percibido del bloque completo, de 1 (muy fácil) a 10 (máximo). */
  effort?: number | null;
  enjoyment?: Enjoyment | null;
}

export interface ChatMessage {
  id: string;
  sender: 'app' | 'user';
  text: string;
  detail?: string;
  badge?: string;
  badgeTone?: 'info' | 'success' | 'warning' | 'danger';
  timestamp: string;
}

export interface Session {
  id: string;
  date: string; // YYYY-MM-DD
  routineId?: string;
  routineDayId?: string;
  routineDayName: string;
  splitGroup: SplitGroup;
  startTime: string;
  endTime: string | null;
  durationMin: number | null;
  exhaustion: number | null; // 1-10
  sleepQuality: number | null; // 1-10
  ateBefore: boolean | null;
  wheyTiming: WheyTiming | null;
  warmupNote?: string;
  notes?: string;
  blocks: SessionBlock[];
  chatLog: ChatMessage[];
  /** Punto de extensión reservado para futuras integraciones externas (sin implementar aún). */
  externalMetrics?: Record<string, unknown>;
}

export interface ExerciseSuggestion {
  exerciseId: string;
  recommendedWeightKg: number | null;
  recommendedReps: string;
  reason: string;
  action: 'increase' | 'maintain' | 'start';
}

export interface ExerciseRecord {
  exerciseId: string;
  bestWeightKg: number;
  bestWeightReps: number;
  bestWeightDate: string;
  best1RM: number;
  best1RMDate: string;
}

export interface BodyPhoto {
  id: string;
  label: string;
  dataUrl: string;
}

export interface MeasurementConditions {
  fasting: boolean;
  morning: boolean;
  afterBathroom: boolean;
  noWorkout: boolean;
  toConfirm?: boolean;
  contextLabel?: string;
}

export interface BodyMeasurement {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg: number | null;
  brazoRelajado?: number | null;
  brazoTension?: number | null;
  cintura?: number | null;
  cadera?: number | null;
  musloMaximo?: number | null;
  musloMedio?: number | null;
  pantorrilla?: number | null;
  conditions: MeasurementConditions;
  notes?: string;
  photos?: BodyPhoto[];
  /** Punto de extensión reservado para futuras integraciones externas (sin implementar aún). */
  externalMetrics?: Record<string, unknown>;
}

export interface DailyProteinLog {
  date: string; // YYYY-MM-DD
  reachedGoal: boolean;
  note?: string;
}

/** Registro diario de creatina (sí o no), al lado del de proteína. */
export interface DailyCreatineLog {
  date: string; // YYYY-MM-DD
  taken: boolean;
}

export interface UserProfile {
  name: string;
  birthDate: string;
  heightCm: number | null;
  heightToConfirm: boolean;
  proteinGoalMin: number;
  proteinGoalMax: number;
  monthlyWeightGainGoal: string;
  preferSplitUpperLower: boolean;
  /** Datos que pide el onboarding; todos se pueden omitir. */
  weightKg?: number | null;
  onboardingDone?: boolean;
  language?: AppLanguage;
  goal?: TrainingGoal;
  trainingDaysPerWeek?: number;
  experience?: TrainingExperience;
  /** undefined = no respondió todavía; [] = ninguna. */
  injuries?: InjuryArea[];
  /** Texto libre opcional cuando marca "otra". */
  injuriesNote?: string;
  measuresChoice?: MeasuresChoice;
  splitPreference?: SplitPreference;
  /**
   * `onboardingDone` dice si ya pasó por la puerta del onboarding (entra a la app).
   * Este campo dice si lo terminó: 'pending' = eligió "Seguir más tarde".
   * Las cuentas anteriores no lo tienen y cuentan como terminadas.
   */
  onboardingStatus?: 'pending' | 'done';
  /** Cerró la tarjeta "Completá tu perfil" de Hoy (en Perfil sigue la entrada). */
  onboardingCardDismissed?: boolean;
}

/** Cuántas veces se mostró cada "¿Sabías que…?" y cuándo fue la última (YYYY-MM-DD). */
export interface TipSeen {
  count: number;
  lastShown: string;
}

/** Informe del nutricionista (antropometría y plan). Es del usuario: viaja con su cuenta. */
export interface ReferenceData {
  anthropometry2023: {
    date: string;
    weightKg: number;
    heightCm: number;
    muscleBoneRatio: number;
    muscleBoneRef: string;
    skinfoldsSumMm: number;
    skinfoldsRef: string;
    skinfolds: { name: string; mm: number }[];
    components: { name: string; pct: number; kg: number; ref: string }[];
    goalSummary: string;
    note: string;
  };
  nutrition2023: {
    calculatedForKg: number;
    stage: string;
    portions: { group: string; count: number }[];
    wheyNote: string;
    creatineNote: string;
    proteinGoalNote: string;
  };
  perimeterReferences: Record<
    'weightKg' | 'brazoDiff' | 'cintura' | 'cadera' | 'musloMaximo' | 'musloMedio' | 'pantorrilla',
    string
  >;
  /** true cuando son los datos de ejemplo del repo, no los del usuario. */
  isDemo?: boolean;
}

export interface AppState {
  version: number;
  profile: UserProfile;
  reference: ReferenceData;
  exercises: Exercise[];
  routines: Routine[];
  activeRoutineId: string;
  sessions: Session[];
  activeSessionId: string | null;
  measurements: BodyMeasurement[];
  proteinLogs: DailyProteinLog[];
  /** Opcional: los estados guardados antes de que existiera pueden no tenerlo. */
  creatineLogs?: DailyCreatineLog[];
  /** Consejos "¿Sabías que…?" ya mostrados, por id. Opcional por compatibilidad. */
  tipsSeen?: Record<string, TipSeen>;
}

export type TabId = 'hoy' | 'rutina' | 'ejercicios' | 'progreso' | 'cuerpo' | 'perfil';
