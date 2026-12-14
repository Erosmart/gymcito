import type { AppLanguage } from '../types/gym';

/**
 * Textos de la landing y del onboarding en español e inglés.
 * Los textos de la app por dentro (Hoy, Rutina, etc.) están en `src/i18n/appCopy.ts`.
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
      panel: {
        title: 'Tu semana',
        subtitle: 'Así se ve Gymcito por dentro',
        gaugeCaption: 'sesiones de 4',
        gaugeAria: '3 de 4 sesiones de la semana hechas (datos de ejemplo)',
        stats: [
          { label: 'Sentadilla', value: '82,5', unit: 'kg', delta: '+2,5 kg vs. la anterior' },
          { label: 'Esfuerzo medio', value: '7,5', unit: 'de 10', delta: 'Zona de progreso' },
          { label: 'Proteína hoy', value: '128', unit: 'g', delta: 'Faltan 22 g' },
          { label: 'Peso corporal', value: '74,2', unit: 'kg', delta: '−0,4 kg en 2 semanas' },
        ],
        note: 'Próxima: Inferior B · 4 ejercicios',
      },
      stats: [
        { value: '1 toque', label: 'para repetir tu última serie' },
        { value: '1 a 10', label: 'escala de esfuerzo por ejercicio' },
        { value: 'Offline', label: 'funciona sin señal en el gimnasio' },
      ],
    },
    biohack: {
      chip: 'Biohackeá tu cuerpo',
      label: 'Ingeniería aplicada a tu cuerpo',
      title: 'Biohackeá tu cuerpo',
      lead: 'En ingeniería se modela un sistema para sacarle el máximo beneficio con el mínimo costo y el mínimo tiempo. Gymcito hace lo mismo con tu entrenamiento: tu cuerpo es el sistema, cada serie es un dato y la app ajusta las variables para que progreses más en menos tiempo.',
      maxTitle: 'Maximizamos',
      max: ['Fuerza y masa muscular', 'Constancia semana a semana', 'Salud a largo plazo'],
      minTitle: 'Minimizamos',
      min: ['Tiempo en el gimnasio', 'Riesgo de lesión', 'Semanas de estancamiento'],
      steps: [
        { title: 'Medir', text: 'Cada serie, el esfuerzo del 1 al 10, tu peso, tus medidas y tu proteína.' },
        { title: 'Modelar', text: 'Con esos datos calculamos tu 1RM estimado, tu volumen por músculo y tu tendencia.' },
        { title: 'Optimizar', text: 'Te decimos cuándo subir el peso y cuánto, y detectamos lo que se estancó.' },
      ],
      backingTitle: 'Con respaldo profesional, no inventado por una IA',
      backing: [
        {
          title: 'Rutinas revisadas por un entrenador',
          text: 'Las rutinas base las revisó un profesor de educación física y entrenador titulado.',
        },
        {
          title: 'Alimentación hecha por un nutricionista',
          text: 'Las pautas de alimentación salen de un plan armado por un nutricionista. La meta de proteína se adapta a tu peso.',
        },
      ],
      backingNote: 'Todo se basa en evidencia científica. Por eso decimos que biohackeamos el cuerpo: más resultado, en menos tiempo.',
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
          title: 'Proteína y creatina',
          text: 'Tu meta diaria de proteína calculada con tu peso, la creatina del día y si comiste antes de entrenar.',
        },
      ],
    },
    progress: {
      label: 'Tu progreso',
      title: 'Mirá tu progreso',
      text: 'Cada serie suma a tus gráficos: peso de trabajo, 1RM estimado, volumen por músculo y esfuerzo promedio por sesión.',
      chartTitle: 'Press de banca · 1RM estimado',
      sample: 'Datos de ejemplo',
      points: [
        { label: '4/11', value: 52.5 },
        { label: '11/11', value: 54 },
        { label: '18/11', value: 55 },
        { label: '25/11', value: 57.5 },
        { label: '2/12', value: 58 },
        { label: '9/12', value: 60 },
      ],
      highlights: [
        'Te avisa cuándo subir el peso, y cuánto.',
        'Detecta si un ejercicio se estancó.',
        'Separa las molestias y el dolor para que no los pases por alto.',
      ],
    },
    devices: {
      label: 'Dispositivos',
      title: 'Lo que viene',
      text: 'Integraciones y funciones en desarrollo. Mientras tanto, cargar todo a mano lleva segundos.',
      items: [
        {
          icon: 'moon',
          title: 'Análisis de descanso',
          text: 'Sueño y recuperación entre sesiones, para saber si hoy conviene apretar o aflojar.',
        },
        {
          icon: 'bluetooth',
          title: 'Balanza inteligente Xiaomi',
          text: 'El peso de cada mañana cargado solo desde tu balanza.',
        },
        {
          icon: 'heart',
          title: 'Pulsera Xiaomi',
          text: 'Pulso durante el ejercicio y en reposo, desde tu pulsera.',
        },
        {
          icon: 'watch',
          title: 'Apple Watch',
          text: 'Integración con tu reloj para ver la serie y el descanso en la muñeca.',
        },
        {
          icon: 'salad',
          title: 'Plan de alimentación para vos',
          text: 'El plan del nutricionista adaptado a tu peso, tu objetivo y tus días de entrenamiento.',
        },
      ],
    },
    faq: {
      label: 'Preguntas frecuentes',
      title: 'Lo que te estás preguntando',
      items: [
        {
          q: '¿Mis datos son privados?',
          a: 'Sí. Sin cuenta, todo queda guardado en tu teléfono y no sale de ahí. Si iniciás sesión, tus datos se guardan en tu propio espacio en la nube de AWS y solo vos podés verlos. No hay publicidad ni se venden datos.',
        },
        {
          q: '¿Funciona sin conexión?',
          a: 'Sí. Gymcito se instala como app desde el navegador y registra series, descansos y mediciones sin señal, que es lo normal adentro de un gimnasio.',
        },
        {
          q: '¿Es gratis?',
          a: 'Sí, es gratis y el código es abierto. Lo podés ver y mejorar en GitHub.',
        },
      ],
    },
    footer: {
      repo: 'Código en GitHub',
      credit: 'Hecho para el hackathon “Amplify Your Ideas” de AWS, con AWS Amplify.',
      article: 'Artículo del proyecto',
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
      voiceBadge: 'Nuevo',
      voiceText:
        'Tocá el micrófono y hablá: te saluda, te dice qué ejercicio sigue y con cuánto peso, y anota lo que le contás (“hice 12 con 80”). Te pregunta el esfuerzo si te lo olvidás. Necesita cuenta.',
    },
    cta: {
      title: 'Empezá hoy. Tus datos se guardan en tu teléfono y, con tu cuenta, también en la nube.',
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
      goal: 'Tu objetivo',
      goals: { gain_muscle: 'Ganar músculo', lose_fat: 'Bajar grasa', maintain: 'Mantener' },
      days: 'Días por semana que vas a entrenar',
      proteinPreview: (min: number, max: number) =>
        `Tu meta de proteína: ${min} a ${max} g por día (1,6 a 2,2 g por kg).`,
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
      panel: {
        title: 'Your week',
        subtitle: 'What Gymcito looks like inside',
        gaugeCaption: 'sessions of 4',
        gaugeAria: '3 of 4 sessions done this week (sample data)',
        stats: [
          { label: 'Squat', value: '82.5', unit: 'kg', delta: '+2.5 kg vs. last time' },
          { label: 'Average effort', value: '7.5', unit: 'of 10', delta: 'Progress zone' },
          { label: 'Protein today', value: '128', unit: 'g', delta: '22 g to go' },
          { label: 'Body weight', value: '74.2', unit: 'kg', delta: '−0.4 kg in 2 weeks' },
        ],
        note: 'Next: Lower B · 4 exercises',
      },
      stats: [
        { value: '1 tap', label: 'to repeat your last set' },
        { value: '1 to 10', label: 'effort scale per exercise' },
        { value: 'Offline', label: 'works with no signal at the gym' },
      ],
    },
    biohack: {
      chip: 'Biohack your body',
      label: 'Engineering applied to your body',
      title: 'Biohack your body',
      lead: 'Engineers model a system to get the most benefit at the lowest cost and in the least time. Gymcito does the same with your training: your body is the system, every set is a data point, and the app tunes the variables so you progress more in less time.',
      maxTitle: 'We maximize',
      max: ['Strength and muscle', 'Week-to-week consistency', 'Long-term health'],
      minTitle: 'We minimize',
      min: ['Time at the gym', 'Injury risk', 'Weeks stuck on a plateau'],
      steps: [
        { title: 'Measure', text: 'Every set, effort from 1 to 10, your weight, your measurements and your protein.' },
        { title: 'Model', text: 'From that data we estimate your 1RM, your volume per muscle and your trend.' },
        { title: 'Optimize', text: 'We tell you when to add weight and how much, and flag what has stalled.' },
      ],
      backingTitle: 'Backed by professionals, not made up by an AI',
      backing: [
        {
          title: 'Routines reviewed by a coach',
          text: 'The base routines were reviewed by a certified physical education teacher and coach.',
        },
        {
          title: 'Nutrition by a nutritionist',
          text: 'The nutrition guidelines come from a plan written by a nutritionist. Your protein target adapts to your weight.',
        },
      ],
      backingNote: 'Everything is grounded in scientific evidence. That is why we say we biohack the body: more results, in less time.',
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
          title: 'Protein and creatine',
          text: 'Your daily protein goal based on your weight, today’s creatine and whether you ate before training.',
        },
      ],
    },
    progress: {
      label: 'Your progress',
      title: 'See your progress',
      text: 'Every set feeds your charts: working weight, estimated 1RM, volume per muscle and average effort per session.',
      chartTitle: 'Bench press · estimated 1RM',
      sample: 'Sample data',
      points: [
        { label: '11/4', value: 52.5 },
        { label: '11/11', value: 54 },
        { label: '11/18', value: 55 },
        { label: '11/25', value: 57.5 },
        { label: '12/2', value: 58 },
        { label: '12/9', value: 60 },
      ],
      highlights: [
        'Tells you when to go up in weight, and by how much.',
        'Spots exercises that have plateaued.',
        'Flags discomfort and pain so you don’t miss them.',
      ],
    },
    devices: {
      label: 'Devices',
      title: 'What’s next',
      text: 'Integrations and features in progress. Until then, logging everything by hand takes seconds.',
      items: [
        {
          icon: 'moon',
          title: 'Rest analysis',
          text: 'Sleep and recovery between sessions, so you know whether to push or ease off today.',
        },
        {
          icon: 'bluetooth',
          title: 'Xiaomi smart scale',
          text: 'Your morning weight logged automatically from your scale.',
        },
        {
          icon: 'heart',
          title: 'Xiaomi band',
          text: 'Pulse during exercise and at rest, from your band.',
        },
        {
          icon: 'watch',
          title: 'Apple Watch',
          text: 'See your set and rest timer on your wrist.',
        },
        {
          icon: 'salad',
          title: 'A nutrition plan for you',
          text: 'The nutritionist’s plan adapted to your weight, your goal and your training days.',
        },
      ],
    },
    faq: {
      label: 'FAQ',
      title: 'What you are probably wondering',
      items: [
        {
          q: 'Is my data private?',
          a: 'Yes. Without an account, everything stays on your phone. If you sign in, your data is stored in your own private space in the AWS cloud and only you can see it. No ads, and your data is never sold.',
        },
        {
          q: 'Does it work offline?',
          a: 'Yes. Gymcito installs as an app from your browser and logs sets, rests and measurements with no signal, which is how most gyms are.',
        },
        {
          q: 'Is it free?',
          a: 'Yes, it is free and open source. You can read and improve the code on GitHub.',
        },
      ],
    },
    footer: {
      repo: 'Code on GitHub',
      credit: 'Built for the AWS “Amplify Your Ideas” hackathon, with AWS Amplify.',
      article: 'Project article',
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
      voiceBadge: 'New',
      voiceText:
        'Tap the mic and talk: it greets you, tells you the next exercise and the weight, and logs what you say (“12 reps at 80”). It asks for your effort if you forget. Needs an account.',
    },
    cta: {
      title: 'Start today. Your data is saved on your phone and, with an account, in the cloud too.',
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
      goal: 'Your goal',
      goals: { gain_muscle: 'Gain muscle', lose_fat: 'Lose fat', maintain: 'Maintain' },
      days: 'Days per week you plan to train',
      proteinPreview: (min: number, max: number) =>
        `Your protein goal: ${min} to ${max} g per day (1.6 to 2.2 g per kg).`,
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
