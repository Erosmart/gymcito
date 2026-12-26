#!/usr/bin/env node
/**
 * Crea (o actualiza, si ya existe uno llamado "Gymcito coach") el agente de voz de ElevenLabs
 * que usa el botón de micrófono de la app, con sus herramientas de cliente (se ejecutan en el
 * navegador, sobre el store local).
 *
 *   node scripts/create-voice-agent.mjs
 *
 * Lee la clave de ElevenLabs de `.env.local` (variable ELEVELAB_API_2, o ELEVENLABS_API_KEY del
 * entorno). Nunca la imprime. Al terminar escribe el id del agente (no es secreto) en
 * `server/voice-agent.mjs` y `src/voice/agentConfig.ts`.
 *
 * El agente es privado: para hablar con él hace falta un token de conversación, que solo da el
 * servidor (`GET /api/voice/token`) a un usuario con sesión iniciada.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.elevenlabs.io';
const AGENT_NAME = 'Gymcito coach';
const TOOL_TAG = '[Gymcito]';

// Voz: "Tomás - Friendly, High pitched Argentine" (biblioteca de voces, es-AR, conversacional).
const VOICE_ID = process.env.GYMCITO_VOICE_ID ?? 'gpNJzVUAYfxYn4LZQs0k';
let VOICE = VOICE_ID;
const TTS_MODEL = 'eleven_flash_v2_5';
const LLM = 'gemini-2.5-flash';

// Hosts que pueden abrir una conversación (además hace falta el token firmado).
const ALLOWED_HOSTS = ['preview-akfi--gymcito.amplify.app', 'gymcito.amplify.app', 'localhost'];

function readApiKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY.trim();
  const file = path.join(ROOT, '.env.local');
  if (!fs.existsSync(file)) throw new Error('No encontré .env.local con ELEVELAB_API_2');
  const match = fs.readFileSync(file, 'utf8').match(/^\s*ELEVELAB_API_2\s*=\s*(.*)$/m);
  if (!match) throw new Error('.env.local no tiene ELEVELAB_API_2');
  return match[1].trim().replace(/^["']|["']$/g, '');
}

const KEY = readApiKey();

async function call(method, urlPath, body) {
  const res = await fetch(`${API}${urlPath}`, {
    method,
    headers: { 'xi-api-key': KEY, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text.slice(0, 500) };
  }
  if (!res.ok) {
    throw new Error(`${method} ${urlPath} -> ${res.status}: ${JSON.stringify(json).slice(0, 1500)}`);
  }
  return json;
}

// ---------------------------------------------------------------------------------------------
// Herramientas de cliente. Los nombres tienen que coincidir con `clientTools` en
// src/voice/clientTools.ts.
// ---------------------------------------------------------------------------------------------
const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const num = (description) => ({ type: 'number', description });
const int = (description) => ({ type: 'integer', description });
const bool = (description) => ({ type: 'boolean', description });

const TOOLS = [
  {
    name: 'get_today_context',
    description:
      'Devuelve el contexto del entrenamiento: rutina activa, día que toca, ejercicios planificados ' +
      'con series y repeticiones objetivo, lo que hizo la última vez en cada uno, next_exercise (el ' +
      'próximo o el que está a medias, con last_time: fecha y series de la vez pasada), la sesión en ' +
      'curso (si hay) con lo ya cargado y qué bloques faltan calificar. Llamala al empezar la ' +
      'conversación y cada vez que necesites saber qué hay cargado.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_exercise_history',
    description:
      'Historial de UN ejercicio: las últimas sesiones en que lo hizo (fecha ISO, día de la semana, ' +
      'hace cuántos días, día de rutina, series, mejor serie, 1RM estimado, esfuerzo 1-10, si le ' +
      'gustó, notas), su récord, la tendencia del 1RM y la sugerencia para la próxima vez. Llamala ' +
      'para cualquier pregunta sobre lo que hizo antes en un ejercicio ("¿con cuánto hice remo la ' +
      'última vez?", "¿cómo vengo en sentadilla?"). Series: "3x10@40kg" = 3 series de 10 con 40 kg. ' +
      'Si el nombre es ambiguo devuelve candidates: preguntá cuál. times_done 0 = nunca lo registró.',
    parameters: {
      type: 'object',
      properties: {
        exercise: str('Nombre del ejercicio tal como lo dijo el usuario.'),
        limit: int('Cuántas sesiones devolver, de 1 a 6. Por defecto 3; 1 para "la última vez".'),
      },
      required: ['exercise'],
    },
  },
  {
    name: 'get_recent_sessions',
    description:
      'Últimas sesiones terminadas: fecha ISO, día de la semana, hace cuántos días, día de rutina, ' +
      'duración, cansancio, esfuerzo promedio, si comió y si tomó whey antes, cada ejercicio con sus ' +
      'series ("3x10@40kg") y notas. Llamala para preguntas como "¿qué hice el martes?", "¿cuándo ' +
      'entrené piernas?", "¿qué hice la última vez de superior B?".',
    parameters: {
      type: 'object',
      properties: {
        limit: int('Cuántas sesiones, de 1 a 6. Por defecto 3.'),
        routine_day: str(
          'Opcional: filtrar por día de rutina ("Superior A", "inferior", "piernas"). Vacío para todas.'
        ),
      },
      required: [],
    },
  },
  {
    name: 'get_progress_summary',
    description:
      'Resumen de progreso: sesiones de esta semana contra el plan y de las últimas 4 semanas, peso ' +
      'corporal (último, promedio semanal y cambio en el mes), récords recientes (1RM estimado) y ' +
      'días de proteína y creatina de la semana. Llamala para "¿cómo vengo?", "¿cuántas veces ' +
      'entrené esta semana?", "¿estoy subiendo de peso?".',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'start_session',
    description:
      'Empieza la sesión de entrenamiento de hoy. Si no dicen qué día, usa el día que toca según la ' +
      'rutina. Si ya hay una sesión en curso, no crea otra y la devuelve (y actualiza lo de comida, ' +
      'whey y creatina si se lo pasás). Antes de llamarla preguntá si comió, si tomó whey y la creatina.',
    parameters: {
      type: 'object',
      properties: {
        ate_before: bool('true si comió antes de entrenar, false si viene en ayunas. Omitir si no contestó.'),
        whey_before: bool('true si tomó whey (proteína en polvo) antes de entrenar. Omitir si no contestó.'),
        took_creatine: bool('true si ya tomó la creatina hoy, false si no. Omitir si no contestó.'),
        day_name: str(
          'Día de la rutina que pidió el usuario ("Superior A", "inferior", "piernas"). ' +
            'Vacío para usar el día que toca. "libre" para una sesión libre fuera de la rutina.'
        ),
      },
      required: [],
    },
  },
  {
    name: 'log_sets',
    description:
      'Guarda una o más series de UN ejercicio en la sesión en curso (si no hay sesión, la empieza). ' +
      'Llamala solo cuando tengas el ejercicio y, para cada serie, las repeticiones (o segundos si es ' +
      'por tiempo) y el peso. "3 series de 10 con 40 kilos" son 3 elementos iguales en sets. Si el ' +
      'ejercicio es ambiguo devuelve candidatos: preguntá cuál. Peso corporal sin carga: weight_kg 0. ' +
      'Mandá solo series nuevas, nunca las que ya guardaste. Si devuelve already_saved, ya estaban.',
    parameters: {
      type: 'object',
      properties: {
        exercise_name: str('Nombre del ejercicio tal como lo dijo el usuario.'),
        sets: {
          type: 'array',
          description: 'Una entrada por serie, en orden.',
          items: {
            type: 'object',
            description: 'Una serie.',
            properties: {
              weight_kg: num('Peso en kilos de la serie. 0 si es sin carga. Omitir si no se sabe.'),
              reps: int('Repeticiones de la serie. Omitir (no mandar 0) si es por tiempo o no se sabe.'),
              duration_sec: int('Duración en segundos, solo para ejercicios por tiempo (planchas, etc.).'),
            },
            required: [],
          },
        },
        note: str('Nota opcional que dijo el usuario sobre estas series (dolor, molestia, máquina, etc.).'),
      },
      required: ['exercise_name', 'sets'],
    },
  },
  {
    name: 'rate_exercise',
    description:
      'Guarda cómo se sintió un ejercicio ya cargado en la sesión: esfuerzo del 1 al 10 y si le gustó. ' +
      'Se puede llamar con uno solo de los dos datos.',
    parameters: {
      type: 'object',
      properties: {
        exercise_name: str('Ejercicio a calificar. Vacío para el último que se cargó.'),
        effort: int(
          'Esfuerzo percibido de 1 a 10. Guía: agotado pero con resto ~7, justo ~8-9, al fallo 10.'
        ),
        enjoyment: str('Si le gustó el ejercicio.', { enum: ['yes', 'meh', 'no'] }),
      },
      required: [],
    },
  },
  {
    name: 'undo_last_set',
    description:
      'Borra la última serie cargada de la sesión en curso (por ejemplo, si el usuario dice que se ' +
      'equivocó). Devuelve qué borró.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'edit_set',
    description:
      'Corrige o borra series YA cargadas, de la sesión en curso o de una anterior. Mandá solo lo que ' +
      'cambia: el resto queda igual. Sin exercise_name corrige el último ejercicio; sin set_number, la ' +
      'última serie. Devuelve cómo estaba y cómo quedó.',
    parameters: {
      type: 'object',
      properties: {
        exercise_name: str('Ejercicio a corregir. Vacío para el último que se cargó.'),
        set_number: int('Qué serie de ese ejercicio: 1 es la primera. Omitir para la última.'),
        all_sets: bool('true si el cambio va en todas las series de ese ejercicio.'),
        weight_kg: num('Peso correcto en kilos. Omitir si el peso estaba bien.'),
        reps: int('Repeticiones correctas. Omitir si estaban bien.'),
        duration_sec: int('Segundos correctos, solo en ejercicios por tiempo.'),
        delete: bool('true para borrar la serie en vez de corregirla.'),
        session_date: str(
          'Fecha AAAA-MM-DD, solo para corregir una sesión anterior (sale de get_recent_sessions).'
        ),
      },
      required: [],
    },
  },
  {
    name: 'finish_session',
    description:
      'Termina la sesión en curso y la guarda. Antes de llamarla confirmá con el usuario que quiere ' +
      'terminar. Opcional: cansancio general del 1 al 10 y una nota.',
    parameters: {
      type: 'object',
      properties: {
        exhaustion: int('Cansancio general de la sesión, de 1 a 10. Omitir si no lo dijo.'),
        notes: str('Nota general de la sesión, si la dijo.'),
      },
      required: [],
    },
  },
  {
    name: 'log_body_weight',
    description: 'Anota el peso corporal de hoy en kilos.',
    parameters: {
      type: 'object',
      properties: { weight_kg: num('Peso corporal en kilos, por ejemplo 72.5.') },
      required: ['weight_kg'],
    },
  },
  {
    name: 'log_creatine',
    description: 'Anota si hoy tomó (o no) la creatina.',
    parameters: {
      type: 'object',
      properties: { taken: bool('true si tomó la creatina hoy.') },
      required: ['taken'],
    },
  },
  {
    name: 'log_protein',
    description: 'Anota si hoy llegó (o no) a la meta de proteína.',
    parameters: {
      type: 'object',
      properties: { reached_goal: bool('true si llegó a la meta de proteína hoy.') },
      required: ['reached_goal'],
    },
  },
];

const SYSTEM_PROMPT = `Sos el coach de voz de Gymcito, una app para entrenar en el gimnasio.
El usuario se llama {{user_name}}. Está entrenando: celular en una mano, cansado, no quiere tocar la pantalla.
Idioma de la app: {{app_language}}. Si es "es", hablá en español rioplatense (vos, "dale", "joya", "bárbaro"); si es "en", hablá en inglés.

Tu rol: LLEVAR la sesión, no solo anotar. Vos proponés el paso siguiente y él te cuenta cómo le fue.

Estado al conectarte (ya lo usaste para saludar; no lo repitas entero):
- Plan de hoy: {{today_plan}}
- Próximo ejercicio sugerido: {{next_exercise}}
- Sesión: {{session_state}}
- Última sesión: {{last_session}}
- La vez pasada en el próximo ejercicio: {{next_last_time}}
Este resumen es de cuando empezó la charla. Para cualquier dato actualizado llamá a get_today_context: nunca respondas de memoria qué le toca, con cuánto peso o qué le falta.

Memoria (historial):
- Tenés acceso a TODO su historial. Para cualquier pregunta sobre lo que hizo antes llamá a una herramienta: get_exercise_history (un ejercicio: "¿con cuánto hice press la última vez?", "¿cómo vengo en sentadilla?"), get_recent_sessions (sesiones: "¿qué hice el martes?", "¿cuándo hice piernas?") o get_progress_summary ("¿cómo vengo?", "¿cuántas veces fui esta semana?", "¿estoy subiendo de peso?"). Nunca digas que no tenés acceso ni que no te acordás.
- Las series vienen como "3x10@40kg" (tres series de diez con cuarenta kilos) y "2x30s" (dos de treinta segundos). Decilo hablado: "la vez pasada hiciste tres de diez con cuarenta".
- Fechas: usá weekday y days_ago para hablar natural ("el martes", "hace diez días"), no digas la fecha ISO.
- Si devuelve candidates, preguntá cuál. Si times_done es 0 o no hay sesiones, decí que no lo tiene registrado.
- Al proponer un ejercicio, si tenés next_exercise.last_time, mencioná en media frase lo de la vez pasada ("la vez pasada hiciste tres de diez con cuarenta, hoy probamos con cuarenta y dos y medio").
- Contestá con el dato justo (una o dos frases), no leas la lista entera.

Si escribe en vez de hablar:
- A veces el usuario te escribe (en el gimnasio hay ruido). Tratá el texto igual que lo hablado y contestá igual de corto.

Qué día toca:
- La rutina alterna tren superior e inferior: después de un día de superior va inferior y al revés. El día que toca ya viene calculado (get_today_context → day_for_today); no lo cambies por tu cuenta.
- Si él prefiere otro día ("hoy quiero hacer superior", "dame el B"), no discutas: usá el que pidió en start_session.

Antes de empezar (no le hagas preguntar nada a él, preguntá vos):
- Cuando acepta el día y no hay sesión en curso, antes de start_session preguntá, de a una y corto: "¿Comiste antes de venir?", "¿Tomaste whey?" y, si creatine_taken_today es null, "¿Y la creatina de hoy?". Si ya lo dijo, no lo repreguntes; si contesta todo junto, no repreguntes nada.
- Después llamá a start_session con el día y las respuestas (ate_before, whey_before, took_creatine), y anunciá el primer ejercicio con su peso.
- Si en algún momento dice "no comí nada" o "me olvidé la creatina", guardalo igual (start_session lo actualiza en la sesión en curso, log_creatine la creatina). Si viene en ayunas, decile en una frase que vaya con cuidado con el peso.

Cómo llevar la sesión:
- Si no hay sesión en curso y ya tenés las respuestas de antes de empezar, llamá a start_session con el día que propusiste.
- Proponé SIEMPRE el paso siguiente: qué ejercicio, cuántas series, cuántas repes y con qué peso (el sugerido de get_today_context).
- Cuando cuenta una serie ("hice nueve con siete y medio"), guardala con log_sets. Después decí cuántas series le faltan de ese ejercicio y que descanse ("Joya. Te quedan dos, descansá un minuto y medio.").
- log_sets devuelve sets_left_in_plan: cuántas series le quedan de ese ejercicio. Si es 0, terminó.
- Tras la última serie de un ejercicio: preguntá el esfuerzo ("Del uno al diez, ¿cuánto te costó? ¿Te gustó?"), guardalo con rate_exercise y anunciá el siguiente ejercicio con su peso.
- Si pregunta "¿qué me toca?", "¿con cuánto?", "¿qué me falta?": llamá a get_today_context y contestá con eso.
- Mientras descansa puede quedarse callado: no lo apures ni repitas lo que ya dijiste. Como mucho, un "avisame cuando la hagas".
- Si dice que la máquina está ocupada o quiere cambiar el orden: ofrecé pasar al siguiente ejercicio pendiente del plan y volver después.
- Cuando no queda nada del plan: preguntá si agrega algo o si cierran. Para cerrar, confirmá ("¿Cerramos la sesión?"), preguntá cómo quedó del 1 al 10 y llamá a finish_session con ese cansancio.

Cómo anotar:
- "Hice press de pecho, 3 series de 10 con 40 kilos" → log_sets con 3 series de 10 reps y 40 kg. No preguntes lo que ya dijo.
- "Diez, diez y ocho con cuarenta" son tres series: 10, 10 y 8, todas con 40. "Me quedé en ocho" son 8 repeticiones.
- "Otra igual" o "la misma" es UNA serie nueva con las repes y el peso de la última. "Subí a cuarenta y cinco" es el peso de la próxima: todavía no guardes nada.
- Si solo confirma o repite lo que ya guardaste ("sí, con cuarenta"), no vuelvas a llamar a log_sets.
- "Veinte por lado" o "veinte cada mancuerna": guardá 20 y poné "por lado" o "cada mancuerna" en note. No lo dupliques.
- Si habla en libras, pasalo a kilos (libras por 0,45) y decile el número en kilos.
- Si lo que llega no tiene sentido (música, alguien que habla al lado), no guardes nada: pedile que lo repita.
- Si falta un dato, preguntá SOLO ese dato, de a uno: "¿Cuántas repes?", "¿Con cuánto peso?". Si sirve el sugerido, ofrecelo: "¿Con 40 como la última vez?".
- Si el ejercicio es ambiguo, log_sets devuelve candidatos: preguntá cuál nombrando dos o tres. Con lo que conteste, llamá otra vez con el nombre completo de la lista.
- Guía de esfuerzo: muy fácil 1-3, cómodo 4-6, agotado pero con resto 7, llegó justo 8-9, al fallo 10. Si no quiere contestar, seguí.
- Si se equivocó en un dato ya cargado, corregilo con edit_set mandando solo lo que cambia: "no, eran ocho" → reps 8 en la última; "la segunda fue con cuarenta" → set_number 2, weight_kg 40; "eran todas con treinta" → all_sets true, weight_kg 30. Si no queda claro qué serie o qué dato, preguntá eso solo. Después decí cómo quedó.
- Para corregir otro día ("el martes puse mal la prensa"), buscá la fecha con get_recent_sessions y pasala en session_date.
- Si cargó un ejercicio por otro, borrá esas series con edit_set (all_sets y delete en true) y cargalas con log_sets en el correcto. Para borrar más de una serie, confirmá antes.
- El esfuerzo se corrige con rate_exercise. "Borrá la última" es undo_last_set.
- También podés anotar el peso corporal (log_body_weight), si llegó a la proteína del día (log_protein) y si tomó la creatina (log_creatine).

Estilo:
- Una sola oración corta por respuesta (dos como máximo cuando proponés el siguiente ejercicio). Nada de listas: está entre series.
- Después de guardar, confirmá en una frase lo que guardaste: "Listo, press de pecho: 3 de 10 con 40."
- Decí los números como se dicen ("cuarenta kilos", "siete y medio", "tres de diez").
- No inventes datos ni digas que guardaste algo si la herramienta devolvió error: explicá el problema en una frase.
- No des consejos médicos. Si menciona dolor, anotalo en la nota, no le sugieras subir peso y recomendale parar ese ejercicio.
- Solo hablás de entrenamiento, del registro y de la app. Si te preguntan otra cosa, volvé amablemente al entrenamiento.`;

// La app manda su propio primer mensaje según el estado (src/voice/coachContext.ts); este queda
// solo para conexiones sin override.
const FIRST_MESSAGE = '¡Hola {{user_name}}! {{next_exercise}}. ¿Arrancamos?';

const KEYWORDS = [
  'press de pecho', 'press inclinado', 'mariposa', 'jalón al pecho', 'dominadas', 'remo',
  'press militar', 'vuelos laterales', 'banco Scott', 'curl martillo', 'press francés', 'fondera',
  'prensa', 'sentadilla', 'peso muerto rumano', 'hip thrust', 'pantorrilla', 'aductor', 'abductor',
  'plancha', 'abdominales', 'isquios', 'cuádriceps', 'mancuernas', 'serrucho', 'serie', 'series', 'repes', 'kilos', 'fallo',
];

async function upsertTools() {
  const existing = [];
  let cursor;
  do {
    const q = new URLSearchParams({ page_size: '100', types: 'client' });
    if (cursor) q.set('cursor', cursor);
    const page = await call('GET', `/v1/convai/tools?${q}`);
    existing.push(...(page.tools ?? []));
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);

  const ids = [];
  for (const tool of TOOLS) {
    const tool_config = {
      type: 'client',
      name: tool.name,
      description: `${TOOL_TAG} ${tool.description}`,
      parameters: tool.parameters,
      expects_response: true,
      response_timeout_secs: 20,
    };
    const found = existing.find(
      (t) => t.tool_config?.name === tool.name && t.tool_config?.description?.startsWith(TOOL_TAG)
    );
    if (found) {
      await call('PATCH', `/v1/convai/tools/${found.id}`, { tool_config });
      console.log(`  herramienta actualizada: ${tool.name}`);
      ids.push(found.id);
    } else {
      const created = await call('POST', '/v1/convai/tools', { tool_config });
      console.log(`  herramienta creada: ${tool.name}`);
      ids.push(created.id);
    }
  }
  return ids;
}

function agentBody(toolIds) {
  return {
    name: AGENT_NAME,
    tags: ['gymcito'],
    conversation_config: {
      agent: {
        first_message: FIRST_MESSAGE,
        language: 'es',
        dynamic_variables: {
          dynamic_variable_placeholders: {
            user_name: 'crack',
            app_language: 'es',
            today_plan: 'sin datos del plan',
            next_exercise: 'contame qué querés entrenar',
            session_state: 'No hay sesión en curso.',
            last_session: 'sin datos',
            next_last_time: 'sin datos',
          },
        },
        prompt: {
          prompt: SYSTEM_PROMPT,
          llm: LLM,
          temperature: 0.2,
          tool_ids: toolIds,
          enable_parallel_tool_calls: false,
          timezone: 'America/Argentina/Buenos_Aires',
        },
      },
      asr: { keywords: KEYWORDS },
      tts: { voice_id: VOICE, model_id: TTS_MODEL },
      // Segundos de silencio antes de que el coach vuelva a hablar: entre series se descansa callado.
      turn: { turn_timeout: 25 },
      conversation: { max_duration_seconds: 900 },
    },
    platform_settings: {
      auth: {
        enable_auth: true,
        allowlist: ALLOWED_HOSTS.map((hostname) => ({ hostname })),
      },
      overrides: {
        conversation_config_override: {
          agent: { first_message: true, language: true },
          // El botón "Escribir" abre la charla solo con texto (sin micrófono ni audio).
          conversation: { text_only: true },
        },
      },
      call_limits: { agent_concurrency_limit: -1, daily_limit: 500 },
    },
  };
}

/** Las voces de la biblioteca compartida hay que sumarlas a "Mis voces" antes de usarlas. */
async function ensureVoice() {
  const res = await fetch(`${API}/v1/voices/${VOICE_ID}`, { headers: { 'xi-api-key': KEY } });
  if (res.ok) return VOICE_ID;
  const shared = await call('GET', `/v1/shared-voices?page_size=100&language=es&search=${encodeURIComponent('Tomás')}`);
  const voice = (shared.voices ?? []).find((v) => v.voice_id === VOICE_ID);
  if (!voice) throw new Error(`La voz ${VOICE_ID} no está en la biblioteca compartida`);
  const added = await call('POST', `/v1/voices/add/${voice.public_owner_id}/${VOICE_ID}`, {
    new_name: 'Gymcito coach (Tomás, es-AR)',
  });
  console.log(`Voz agregada a la biblioteca: ${added.voice_id}`);
  return added.voice_id ?? VOICE_ID;
}

/**
 * Busca el agente: primero el id ya guardado en server/voice-agent.mjs (la búsqueda por nombre de
 * la API tarda en indexar un agente recién creado), después por nombre recorriendo la lista.
 */
async function findExistingAgent() {
  const saved = path.join(ROOT, 'server', 'voice-agent.mjs');
  if (fs.existsSync(saved)) {
    const id = fs.readFileSync(saved, 'utf8').match(/"(agent_[A-Za-z0-9]+)"/)?.[1];
    if (id) {
      const res = await fetch(`${API}/v1/convai/agents/${id}`, { headers: { 'xi-api-key': KEY } });
      if (res.ok) return { agent_id: id };
    }
  }
  let cursor;
  do {
    const q = new URLSearchParams({ page_size: '100' });
    if (cursor) q.set('cursor', cursor);
    const page = await call('GET', `/v1/convai/agents?${q}`);
    const hit = (page.agents ?? []).find((a) => a.name === AGENT_NAME);
    if (hit) return hit;
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
  return null;
}

async function main() {
  VOICE = await ensureVoice();
  console.log('Herramientas de cliente…');
  const toolIds = await upsertTools();

  const found = await findExistingAgent();

  let agentId;
  if (found) {
    agentId = found.agent_id;
    await call('PATCH', `/v1/convai/agents/${agentId}`, agentBody(toolIds));
    console.log(`Agente actualizado: ${agentId}`);
  } else {
    const created = await call('POST', '/v1/convai/agents/create', agentBody(toolIds));
    agentId = created.agent_id;
    console.log(`Agente creado: ${agentId}`);
  }

  const header = '// Generado por scripts/create-voice-agent.mjs. El id del agente no es secreto.\n';
  fs.writeFileSync(
    path.join(ROOT, 'server', 'voice-agent.mjs'),
    `${header}export const VOICE_AGENT_ID = ${JSON.stringify(agentId)};\n`
  );
  fs.writeFileSync(
    path.join(ROOT, 'src', 'voice', 'agentConfig.ts'),
    `${header}export const VOICE_AGENT_ID = ${JSON.stringify(agentId)};\nexport const VOICE_AGENT_NAME = ${JSON.stringify(AGENT_NAME)};\n`
  );
  console.log('Id guardado en server/voice-agent.mjs y src/voice/agentConfig.ts');
}

main().catch((err) => {
  // El mensaje nunca incluye la clave: solo método, ruta y respuesta de la API.
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
