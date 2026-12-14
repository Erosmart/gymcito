import type { AppLanguage } from '../types/gym';

/**
 * Textos de la landing y del onboarding en español e inglés.
 * TODO(i18n): el resto de la app (pantallas Hoy, Rutina, etc.) todavía está solo en español.
 * Ver docs/02-FRONTEND-PENDIENTE.md.
 */
export const COPY = {
  es: {
    langToggle: 'EN',
    langToggleLabel: 'Switch to English',
    nav: { enter: 'Entrar' },
    hero: {
      eyebrow: 'Tu entrenamiento, medido de verdad',
      title: 'La herramienta más completa para el gimnasio',
      subtitle:
        'Gymcito registra cada serie, cuánto te costó, tu peso, tus medidas y tu proteína del día, y te dice con qué peso arrancar la próxima vez.',
      primary: 'Empezar ahora',
      secondary: 'Ver qué mide',
      stats: [
        { value: '1 toque', label: 'para repetir tu última serie' },
        { value: '1 a 10', label: 'escala de esfuerzo por ejercicio' },
        { value: 'Offline', label: 'funciona sin señal en el gimnasio' },
      ],
    },
    measures: {
      label: 'Qué medimos',
      title: 'No solo tu rutina',
      soon: 'Próximamente',
      items: [
        {
          icon: 'dumbbell',
          title: 'Rutina y series',
          text: 'Peso, repeticiones y descanso de cada serie, en el orden real en que entrenaste.',
        },
        {
          icon: 'gauge',
          title: 'Escala de esfuerzo',
          text: 'Al terminar cada ejercicio te preguntamos cómo lo sentiste, del 1 al 10, y si te gustó.',
        },
        {
          icon: 'scale',
          title: 'Peso y medidas',
          text: 'Peso corporal, perímetros y fotos, comparados contra tu punto de partida.',
        },
        {
          icon: 'utensils',
          title: 'Alimentación',
          text: 'Tu meta diaria de proteína y si comiste antes de entrenar.',
        },
        {
          icon: 'heart',
          title: 'Ritmo cardíaco',
          text: 'Pulso durante el ejercicio y en reposo, desde tu pulsera Xiaomi.',
          soon: true,
        },
        {
          icon: 'bluetooth',
          title: 'Balanza inteligente',
          text: 'El peso de cada mañana cargado solo desde tu balanza.',
          soon: true,
        },
      ],
    },
    how: {
      label: 'Cómo funciona',
      title: 'Pensada para usar con una mano entre series',
      steps: [
        {
          title: 'Elegí el ejercicio',
          text: 'La app te muestra lo que toca hoy y lo que hiciste la última vez.',
        },
        {
          title: 'Cargá la serie',
          text: 'Botones grandes para peso y repeticiones. Sin teclado.',
        },
        {
          title: 'Contá cómo salió',
          text: 'Esfuerzo del 1 al 10 y qué te frenó. Con eso calculamos tu próximo peso.',
        },
      ],
      voiceTitle: 'Asistente por voz',
      voiceText:
        'Decile “hice 3 de 12 con 80 en la prensa” y lo anota. También te avisa qué tener en cuenta antes de empezar.',
    },
    cta: {
      title: 'Empezá hoy. Tus datos quedan en tu teléfono.',
      button: 'Crear mi perfil',
    },
    onboarding: {
      title: 'Contanos de vos',
      subtitle: 'Sirve para calcular tu meta de proteína y seguir tu progreso. Podés omitirlo.',
      name: 'Nombre',
      weight: 'Peso (kg)',
      height: 'Talla (cm)',
      optional: 'opcional',
      save: 'Guardar y entrar',
      skip: 'Omitir',
      back: 'Volver',
      errWeight: 'Ingresá un peso entre 30 y 250 kg, o dejalo vacío.',
      errHeight: 'Ingresá una talla entre 120 y 230 cm, o dejala vacía.',
    },
  },
  en: {
    langToggle: 'ES',
    langToggleLabel: 'Cambiar a español',
    nav: { enter: 'Open app' },
    hero: {
      eyebrow: 'Your training, actually measured',
      title: 'The most complete tool for the gym',
      subtitle:
        'Gymcito logs every set, how hard it felt, your body weight, your measurements and your daily protein, then tells you what weight to start with next time.',
      primary: 'Get started',
      secondary: 'See what it tracks',
      stats: [
        { value: '1 tap', label: 'to repeat your last set' },
        { value: '1 to 10', label: 'effort scale per exercise' },
        { value: 'Offline', label: 'works with no signal at the gym' },
      ],
    },
    measures: {
      label: 'What we track',
      title: 'More than your routine',
      soon: 'Coming soon',
      items: [
        {
          icon: 'dumbbell',
          title: 'Routine and sets',
          text: 'Weight, reps and rest for every set, in the order you really trained.',
        },
        {
          icon: 'gauge',
          title: 'Effort scale',
          text: 'After each exercise we ask how it felt, from 1 to 10, and whether you liked it.',
        },
        {
          icon: 'scale',
          title: 'Weight and measurements',
          text: 'Body weight, circumferences and photos, compared against your baseline.',
        },
        {
          icon: 'utensils',
          title: 'Nutrition',
          text: 'Your daily protein goal and whether you ate before training.',
        },
        {
          icon: 'heart',
          title: 'Heart rate',
          text: 'Pulse during exercise and at rest, from your Xiaomi band.',
          soon: true,
        },
        {
          icon: 'bluetooth',
          title: 'Smart scale',
          text: 'Your morning weight logged automatically from your scale.',
          soon: true,
        },
      ],
    },
    how: {
      label: 'How it works',
      title: 'Built to use one-handed between sets',
      steps: [
        {
          title: 'Pick the exercise',
          text: 'The app shows what is planned today and what you did last time.',
        },
        {
          title: 'Log the set',
          text: 'Big buttons for weight and reps. No keyboard.',
        },
        {
          title: 'Say how it went',
          text: 'Effort from 1 to 10 and what held you back. We use it to set your next weight.',
        },
      ],
      voiceTitle: 'Voice assistant',
      voiceText:
        'Say “3 sets of 12 at 80 on the leg press” and it logs them. It also tells you what to keep in mind before you start.',
    },
    cta: {
      title: 'Start today. Your data stays on your phone.',
      button: 'Create my profile',
    },
    onboarding: {
      title: 'Tell us about you',
      subtitle: 'We use it to set your protein goal and track progress. You can skip it.',
      name: 'Name',
      weight: 'Weight (kg)',
      height: 'Height (cm)',
      optional: 'optional',
      save: 'Save and continue',
      skip: 'Skip',
      back: 'Back',
      errWeight: 'Enter a weight between 30 and 250 kg, or leave it empty.',
      errHeight: 'Enter a height between 120 and 230 cm, or leave it empty.',
    },
  },
} as const;

export type LandingCopy = (typeof COPY)[AppLanguage];

export function detectLanguage(saved?: AppLanguage): AppLanguage {
  if (saved) return saved;
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('es')) {
    return 'es';
  }
  return 'en';
}
