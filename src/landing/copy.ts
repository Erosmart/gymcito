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
      stepOf: (n: number, total: number) => `Paso ${n} de ${total}`,
      later: 'Seguir más tarde',
      back: 'Volver',
      next: 'Siguiente',
      optional: 'opcional',
      name: '¿Cómo te llamás?',
      experience: {
        title: '¿Ya entrenás o estás por empezar?',
        subtitle: 'Así ajustamos lo que te recomendamos.',
        options: {
          training: 'Ya entreno',
          beginner: 'Estoy empezando',
          returning: 'Vuelvo después de un tiempo',
        },
      },
      days: {
        title: '¿Cuántas veces por semana vas a ir?',
        subtitle: 'Elegí lo que puedas sostener, no lo ideal.',
        other: 'Otra',
        otherHint: 'Elegí de 1 a 7 días',
        perWeek: (n: number) => (n === 1 ? '1 vez' : `${n} veces`),
      },
      goal: {
        title: '¿A dónde querés llegar?',
        subtitle: 'Tu objetivo principal. Lo podés cambiar en Perfil.',
        options: {
          gain_muscle: 'Ganar músculo',
          lose_fat: 'Bajar grasa',
          strength: 'Ganar fuerza',
          health: 'Salud general',
          maintain: 'Mantener',
        },
      },
      injuries: {
        title: '¿Tenés algún dolor o lesión?',
        subtitle: 'Marcá todas las que apliquen. Esto no reemplaza una consulta médica.',
        options: {
          rodilla: 'Rodilla',
          hombro: 'Hombro',
          espalda_baja: 'Espalda baja',
          cuello: 'Cuello',
          muneca: 'Muñeca',
          otra: 'Otra',
        },
        none: 'Ninguna',
        otherArea: 'otra zona',
        notePlaceholder: 'Contanos brevemente (opcional)',
      },
      measures: {
        title: '¿Tenés un estudio antropométrico o médico?',
        subtitle: 'Con tu peso calculamos tu meta de proteína.',
        study: 'Subir mi estudio',
        manual: 'Sé mi peso y talla',
        later: 'No sé / después',
        weight: 'Peso (kg)',
        height: 'Talla (cm)',
        save: 'Guardar y seguir',
        errWeight: 'Ingresá un peso entre 30 y 250 kg, o dejalo vacío.',
        errHeight: 'Ingresá una talla entre 120 y 230 cm, o dejala vacía.',
        proteinPreview: (min: number, max: number) =>
          `Tu meta de proteína: ${min} a ${max} g por día (1,6 a 2,2 g por kg).`,
      },
      plan: {
        title: 'Tu semana recomendada',
        subtitle: (days: number) =>
          days === 1 ? 'Para 1 día por semana' : `Para ${days} días por semana`,
        recommended: 'Recomendado',
        alternatives: 'Elegí tu división (cualquiera de estas funciona)',
        workTitle: 'Te recomendamos trabajar:',
        disclaimer:
          'Es una recomendación general, no una prescripción. Si tenés una lesión o una condición médica, consultá a un profesional antes de empezar.',
        choose: 'Empezar con este plan',
        routineNote: (name: string) => `Vas a arrancar con la rutina "${name}"; la podés cambiar en Rutina.`,
        noRoutineNote:
          'Todavía no hay una rutina cargada para esta división: guardamos tu preferencia. Mientras tanto usás la rutina activa; la podés cambiar en Rutina.',
        weekdays: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
        weekdaysLong: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'],
        splits: {
          full_body: 'Cuerpo completo',
          upper_lower: 'Superior / inferior',
          ul_ppl: 'Superior / inferior + empuje, tirón y piernas',
          ppl: 'Empuje, tirón y piernas',
        },
        kinds: {
          full: 'Completo',
          upper: 'Superior',
          lower: 'Inferior',
          push: 'Empuje',
          pull: 'Tirón',
          legs: 'Piernas',
          rest: 'Descanso',
          light: 'Liviano',
        },
        kindsShort: {
          full: 'C',
          upper: 'S',
          lower: 'I',
          push: 'E',
          pull: 'T',
          legs: 'P',
          rest: '·',
          light: 'L',
        },
        kindDetail: {
          full: 'todo el cuerpo en cada sesión',
          upper: 'pecho, espalda, hombros y brazos',
          lower: 'piernas, glúteos y core',
          push: 'pecho, hombros y tríceps',
          pull: 'espalda y bíceps',
          legs: 'piernas, glúteos y core',
          rest: '',
          light: 'movilidad, caminata o cardio suave',
        },
        times: (n: number) => (n === 1 ? '1 vez por semana' : `${n} veces por semana`),
        splitAbout: {
          full_body: 'Cuerpo completo: cada sesión trabaja todo el cuerpo con pocos ejercicios por zona.',
          upper_lower: 'Superior / inferior: alternás un día de tren superior y uno de piernas.',
          ul_ppl: 'Superior / inferior + empuje, tirón y piernas: mezcla las dos divisiones a lo largo de la semana.',
          ppl: 'Empuje, tirón y piernas: cada día se enfoca en un grupo de movimientos. Rinde más con 5 o 6 días.',
        },
        reasons: {
          few_days: 'Con 1 o 2 días, cuerpo completo te deja trabajar cada músculo cada vez que vas.',
          three_beginner:
            'Con 3 días, cuerpo completo repite cada músculo 3 veces por semana y es fácil de aprender.',
          three_trained:
            'Con 3 días, cuerpo completo da buena frecuencia. Si preferís sesiones enfocadas, superior / inferior también funciona.',
          four_days:
            'Con 4 días, superior / inferior trabaja cada músculo 2 veces por semana con sesiones más enfocadas.',
          five_trained:
            'Con 5 días, superior / inferior más empuje, tirón y piernas suma volumen sin repetir la misma zona dos días seguidos.',
          five_beginner:
            'Con 5 días y poca experiencia, alternar superior / inferior es simple y te deja recuperar.',
          six_plus:
            'Con 6 o 7 días, empuje, tirón y piernas reparte el trabajo para que cada músculo descanse entre sesiones.',
        },
        notes: {
          beginner: 'Las primeras semanas priorizá la técnica con pesos cómodos; la app te dice cuándo subir.',
          returning: 'Volvé con cargas más bajas que las de antes y subí de a poco las primeras 2 o 3 semanas.',
          lose_fat: 'Para bajar grasa pesa más lo que comés; las pesas ayudan a conservar el músculo.',
          strength: 'Para fuerza, priorizá los ejercicios básicos con pocas repeticiones (3 a 6) y descansos largos.',
          health: 'Para tu salud, sumá caminatas o cardio suave en los días de descanso.',
          rest_days: 'Con tantos días, el descanso es parte del plan: si estás cansado, tomate uno libre.',
          injuries: (list: string) =>
            `Marcaste molestias en ${list}: empezá liviano, evitá los movimientos que duelan y consultá a un profesional si el dolor sigue.`,
        },
      },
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
      stepOf: (n: number, total: number) => `Step ${n} of ${total}`,
      later: 'Finish later',
      back: 'Back',
      next: 'Next',
      optional: 'optional',
      name: "What's your name?",
      experience: {
        title: 'Do you already train or are you just starting?',
        subtitle: 'It helps us tune what we recommend.',
        options: {
          training: 'I already train',
          beginner: "I'm just starting",
          returning: "I'm coming back after a break",
        },
      },
      days: {
        title: 'How many times a week will you go?',
        subtitle: 'Pick what you can keep up, not the ideal.',
        other: 'Other',
        otherHint: 'Pick 1 to 7 days',
        perWeek: (n: number) => (n === 1 ? 'once' : `${n} times`),
      },
      goal: {
        title: 'Where do you want to get?',
        subtitle: 'Your main goal. You can change it in Profile.',
        options: {
          gain_muscle: 'Gain muscle',
          lose_fat: 'Lose fat',
          strength: 'Get stronger',
          health: 'General health',
          maintain: 'Maintain',
        },
      },
      injuries: {
        title: 'Any pain or injuries?',
        subtitle: 'Tick all that apply. This does not replace seeing a doctor.',
        options: {
          rodilla: 'Knee',
          hombro: 'Shoulder',
          espalda_baja: 'Lower back',
          cuello: 'Neck',
          muneca: 'Wrist',
          otra: 'Other',
        },
        none: 'None',
        otherArea: 'another area',
        notePlaceholder: 'Tell us briefly (optional)',
      },
      measures: {
        title: 'Do you have an anthropometric or medical report?',
        subtitle: 'We use your weight to set your protein goal.',
        study: 'Upload my report',
        manual: 'I know my weight and height',
        later: "I don't know / later",
        weight: 'Weight (kg)',
        height: 'Height (cm)',
        save: 'Save and continue',
        errWeight: 'Enter a weight between 30 and 250 kg, or leave it empty.',
        errHeight: 'Enter a height between 120 and 230 cm, or leave it empty.',
        proteinPreview: (min: number, max: number) =>
          `Your protein goal: ${min} to ${max} g per day (1.6 to 2.2 g per kg).`,
      },
      plan: {
        title: 'Your recommended week',
        subtitle: (days: number) => (days === 1 ? 'For 1 day a week' : `For ${days} days a week`),
        recommended: 'Recommended',
        alternatives: 'Pick your split (any of these works)',
        workTitle: 'We recommend you train:',
        disclaimer:
          'This is a general recommendation, not a prescription. If you have an injury or a medical condition, check with a professional before you start.',
        choose: 'Start with this plan',
        routineNote: (name: string) => `You will start with the routine "${name}"; you can change it in Routine.`,
        noRoutineNote:
          'There is no routine for this split yet: we saved your preference. Until then you use the active routine; you can change it in Routine.',
        weekdays: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
        weekdaysLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        splits: {
          full_body: 'Full body',
          upper_lower: 'Upper / lower',
          ul_ppl: 'Upper / lower + push, pull and legs',
          ppl: 'Push, pull and legs',
        },
        kinds: {
          full: 'Full body',
          upper: 'Upper',
          lower: 'Lower',
          push: 'Push',
          pull: 'Pull',
          legs: 'Legs',
          rest: 'Rest',
          light: 'Light',
        },
        kindsShort: {
          full: 'F',
          upper: 'U',
          lower: 'L',
          push: 'Pu',
          pull: 'Pl',
          legs: 'Lg',
          rest: '·',
          light: 'Lt',
        },
        kindDetail: {
          full: 'the whole body every session',
          upper: 'chest, back, shoulders and arms',
          lower: 'legs, glutes and core',
          push: 'chest, shoulders and triceps',
          pull: 'back and biceps',
          legs: 'legs, glutes and core',
          rest: '',
          light: 'mobility, walking or easy cardio',
        },
        times: (n: number) => (n === 1 ? 'once a week' : `${n} times a week`),
        splitAbout: {
          full_body: 'Full body: every session trains the whole body with a few exercises per area.',
          upper_lower: 'Upper / lower: you alternate an upper-body day and a leg day.',
          ul_ppl: 'Upper / lower + push, pull and legs: mixes both splits across the week.',
          ppl: 'Push, pull and legs: each day focuses on one group of movements. Works best with 5 or 6 days.',
        },
        reasons: {
          few_days: 'With 1 or 2 days, full body lets you train every muscle each time you go.',
          three_beginner:
            'With 3 days, full body hits every muscle 3 times a week and is easy to learn.',
          three_trained:
            'With 3 days, full body gives good frequency. If you prefer focused sessions, upper / lower works too.',
          four_days:
            'With 4 days, upper / lower trains every muscle twice a week with more focused sessions.',
          five_trained:
            'With 5 days, upper / lower plus push, pull and legs adds volume without hitting the same area two days in a row.',
          five_beginner:
            'With 5 days and little experience, alternating upper / lower is simple and lets you recover.',
          six_plus:
            'With 6 or 7 days, push, pull and legs spreads the work so each muscle rests between sessions.',
        },
        notes: {
          beginner: 'For the first weeks, focus on technique with comfortable weights; the app tells you when to go up.',
          returning: 'Come back with lighter loads than before and build up over the first 2 or 3 weeks.',
          lose_fat: 'To lose fat, what you eat matters most; lifting helps you keep your muscle.',
          strength: 'For strength, prioritize the basic lifts with low reps (3 to 6) and long rests.',
          health: 'For your health, add walks or easy cardio on rest days.',
          rest_days: 'With this many days, rest is part of the plan: if you feel tired, take one off.',
          injuries: (list: string) =>
            `You flagged discomfort in ${list}: start light, skip movements that hurt, and see a professional if the pain persists.`,
        },
      },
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
