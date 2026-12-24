# Plan: coach conversacional por voz

Escrito el 14/12/2026 a partir de revisar el código (no se ejecutó la app). Es un plan para
implementar con Claude Code, en fases. Cada fase se puede pedir por separado.

## 0. Principio de diseño: el usuario no recuerda nada

Pedido del 20/12/2026 y regla que manda sobre todo el resto del plan: **la app lleva la cuenta de
qué dato falta y lo pregunta ella**. El usuario nunca tiene que acordarse de qué anotar ni cuándo
medirse. Cada pregunta es corta, pide un solo dato y se guarda sola. El detalle está en la
sección 13.

## 1. Diagnóstico

La voz **ya existe**, pero es un anotador pasivo y está escondida. Lo que pediste es un coach que
lleva la sesión hablando. La diferencia es de comportamiento y de interfaz, no de tecnología.

| Lo que pediste | Cómo está hoy | Dónde |
| --- | --- | --- |
| Botón moderno, visible por defecto | Micrófono flotante chico, solo en la pestaña Hoy | `src/App.tsx` (~línea 218), `src/voice/VoiceCoachButton.tsx` |
| Al tocarlo, me habla y propone: "hoy te toca piernas, ¿con qué empezamos?" | Saluda con "Contame qué hiciste, te lo anoto" y espera | `FIRST_MESSAGE` y `SYSTEM_PROMPT` en `scripts/create-voice-agent.mjs` |
| Que me diga qué hacer y con cuánto peso | Solo anota lo que le dictan. `get_today_context` trae el plan, pero el prompt no le pide usarlo para guiar | `scripts/create-voice-agent.mjs`, `src/voice/clientTools.ts` |
| "Voy en la segunda serie con tal peso y me salió así" | `log_sets` guarda peso y repeticiones; no guarda cómo salió cada serie (reserva, qué te frenó) | `log_sets` en `clientTools.ts` |
| Que pregunte cómo lo sentí, si di el máximo | Lo pregunta al terminar el ejercicio (1 a 10 y si gustó). Falta por serie y el cierre de la sesión se pregunta poco | `rate_exercise`, `finish_session` |
| Interfaz tipo Claude: aprieto y hablo en tiempo real | La conversación es en tiempo real (WebRTC), pero se ve en un panel chico con 8 líneas | `VoiceCoachButton.tsx`, `voiceCoach.css` |
| Funciona apenas entro | Solo con cuenta e internet. Un invitado ve "Iniciá sesión para usar la voz" | `useVoiceCoach.ts` (`availability`) |
| Historial de peso, talla y cambios por músculo | Hay mediciones y gráficos sueltos en Cuerpo y Progreso; no hay vista de "qué cambió más" | `CuerpoScreen.tsx`, `ProgresoScreen.tsx` |

Lo que está bien y no hay que rehacer: la conexión con ElevenLabs, el token por servidor
(`/api/voice/token`), el manejo de errores de micrófono y las herramientas que escriben en el store.

## 2. Decisiones a tomar antes de empezar

1. **Tecnología de voz.** Hoy es ElevenLabs (voz argentina) con Gemini como modelo. Funciona, pero no
   es de AWS y el hackathon puntúa el uso de servicios de AWS. La alternativa de AWS es Amazon Nova
   Sonic en Bedrock, que conversa en tiempo real y habla español. El problema: necesita una conexión
   abierta de ida y vuelta, y el servidor de Amplify Gen 3 no admite WebSockets (lo dice la skill:
   `troubleshooting-runtime.md`). Habría que conectar el navegador directo a Bedrock con
   credenciales temporales, que es infraestructura aparte.
   **Recomendación:** dejar ElevenLabs para la conversación y sumar Bedrock donde no hace falta
   tiempo real (fase 6). Confirmar en las reglas que se pueden usar servicios de terceros y sumar
   su costo al artículo.
2. **Invitados y jueces.** Un juez que entra sin cuenta no puede probar la voz. Opciones: cuenta de
   demostración con un botón "Probar con datos de ejemplo", o permitir la voz a invitados con un
   límite corto por dirección IP. Sin esto, la función principal del pitch no se puede evaluar.
3. **Idioma de la voz en inglés.** La voz elegida es argentina. Para el modo inglés hay que elegir
   otra voz en el agente o aceptar el acento.

## 3. Fase 1: coach proactivo (lo más importante, poco código)

Objetivo: tocar el botón y que diga algo como "Hola Eros. Hoy te toca Superior A, la última vez
fue el martes. Arrancamos con press militar, tres series con siete kilos y medio. ¿Dale?".

- [x] **Contexto al conectar.** En `useVoiceCoach.ts`, antes de `Conversation.startSession`, armar
      un resumen con una función nueva `buildCoachContext(state)` (en `src/voice/coachContext.ts`):
      día que toca, días desde la última sesión, primer ejercicio con su peso sugerido, si hay
      sesión en curso y qué falta, si hoy ya entrenó. Pasarlo en `dynamicVariables`
      (`today_plan`, `next_exercise`, `session_state`, `last_session`).
- [x] **Saludo según el estado.** Cuatro casos, armados en el cliente y pasados como
      `overrides.agent.firstMessage`:
      sin sesión y toca un día → propone el día; sesión en curso → "seguimos con X, te falta Y";
      ya entrenó hoy → ofrece anotar peso o proteína; sin rutina → pregunta qué quiere hacer.
      Verificar en la configuración del agente que los `overrides` de primer mensaje estén
      permitidos (hoy solo se usan para inglés).
- [x] **Prompt nuevo** en `scripts/create-voice-agent.mjs`. Cambia el rol de "convertir lo que dice
      en datos" a "llevar la sesión". Reglas a agregar:
      - Proponer siempre el siguiente paso: qué ejercicio, cuántas series, con qué peso.
      - Tras guardar una serie: decir cuántas faltan y arrancar el descanso.
      - Tras la última serie de un ejercicio: preguntar esfuerzo y anunciar el siguiente.
      - Si el usuario pregunta ("¿qué me toca?", "¿con cuánto?", "está ocupada la máquina"),
        responder con las herramientas, nunca de memoria.
      - Mantener lo actual: una oración, no inventar datos, sin consejos médicos.
- [x] Volver a correr `node scripts/create-voice-agent.mjs` para actualizar el agente.

**Hecho el 14/12/2026.** `src/voice/coachContext.ts` arma el saludo y las variables; el prompt
nuevo está en el agente. Prueba de los cuatro estados: `npm run check:coach`.

Listo cuando: al abrir la voz sin sesión, el coach nombra el día correcto y el primer ejercicio con
su peso sin que el usuario pregunte.

## 4. Fase 2: modo voz a pantalla completa y botón principal

Objetivo: que se sienta como hablar con un asistente, no como un micrófono pegado en una esquina.

- [ ] **Botón principal.** En la pantalla Hoy, sin sesión, una tarjeta grande arriba de todo:
      círculo animado + "Hablá con tu coach" + subtítulo con lo que toca ("Hoy: Superior A").
      Debajo, más chico, "Prefiero cargar con botones". Con sesión en curso, el botón queda fijo
      abajo al centro, arriba de la barra de navegación, visible en todas las pestañas.
- [ ] **Componente nuevo `src/voice/VoiceMode.tsx`**: capa a pantalla completa que se abre al tocar.
      Contiene:
      - Círculo central que reacciona al audio: un estado visual para conectando, escuchando,
        pensando y hablando. El SDK expone el volumen de entrada y salida; confirmar el nombre de
        los métodos en la documentación de `@elevenlabs/client`.
      - Texto en vivo de lo último que dijo cada uno, grande y legible.
      - **Tarjetas de lo guardado**: cada vez que una herramienta escribe, aparece una tarjeta
        ("Press militar · serie 2 · 9 × 7,5 kg") con botón "Deshacer". Los números sobre fondo
        sólido, como en el resto de la app.
      - Fila fija abajo: silenciar micrófono, teclado (escribir en vez de hablar), cerrar.
      - Respuestas rápidas tocables cuando el coach pregunta algo cerrado: 1 a 10, "me gustó",
        "igual que la anterior". Tocar equivale a decirlo.
- [ ] Mover el estado de la conversación a un contexto (`VoiceProvider` en `App.tsx`) para que no se
      corte al cambiar de pestaña. Hoy vive dentro del botón.
- [ ] La pantalla no se apaga mientras el modo voz está abierto (reusar `useWakeLock`).
- [ ] Si se corta la conexión: cartel claro y botón "Seguir con botones", sin perder lo cargado.
- [ ] Accesibilidad: el círculo es decorativo; los estados se anuncian con texto. Respetar
      `prefers-reduced-motion`.
- [ ] Landing: sacar "Próximamente" del asistente de voz y ponerlo en el hero.

Listo cuando: se puede hacer una sesión entera sin salir del modo voz y sin tocar nada más que
abrir y cerrar.

## 5. Fase 3: serie por serie y escala de esfuerzo

Objetivo: decir "voy por la segunda de press, hice nueve con siete y medio, llegué justo" y que
quede todo guardado.

Tres niveles de esfuerzo, cada uno con su momento. El coach no pregunta lo que ya se dijo.

| Nivel | Cuándo | Qué guarda | Cómo se pregunta |
| --- | --- | --- | --- |
| Serie | Después de cada serie, solo si no lo dijo | `rir` (repeticiones de reserva) y `fatigue` (qué frenó) | "¿Te quedaba alguna más?" |
| Ejercicio | Después de la última serie | `effort` 1 a 10 y `enjoyment` | "Del uno al diez, ¿cuánto te costó? ¿Te gustó?" |
| Sesión | Al cerrar | `exhaustion` 1 a 10, sueño, comida antes, whey | "¿Cómo quedaste del uno al diez?" |

- [ ] `log_sets`: agregar a cada serie `feel` (enum: `easy`, `ok`, `just_made_it`, `barely`,
      `failed`) y `limiter` (enum: `none`, `strength`, `breath`, `burn`, `pain`). El cliente los
      traduce a `rir` y `fatigue` (ya existen en `LoggedSet`).
- [ ] Diccionario de frases en el prompt: "me sobró" → `easy`; "llegué justo" → `just_made_it`;
      "raspando" o "casi no salió" → `barely`; "no llegué" → `failed`; "me faltó fuerza" →
      `strength`; "me quedé sin aire" → `breath`; "me ardía" → `burn`; "me dolió" → `pain`.
- [ ] Herramienta nueva `log_set` para una sola serie con número de serie explícito, así "voy por
      la segunda" no duplica ni saltea.
- [ ] Si `limiter` es `pain`: guardar la nota, no sugerir subir peso y recomendar parar.
- [ ] Después de guardar la última serie, el cliente devuelve en el resultado de la herramienta la
      sugerencia para la próxima vez (`computeExerciseSuggestion`) y el coach la dice en una frase.
- [ ] Usar `effort` en la sugerencia de peso (pendiente también en `02-FRONTEND-PENDIENTE.md`).

Listo cuando: una serie dictada con "llegué justo, me faltó fuerza" aparece en el historial del
ejercicio con reserva 1 y "faltó fuerza".

## 6. Fase 4: herramientas que le faltan al coach

Todas en `src/voice/clientTools.ts` y declaradas en `scripts/create-voice-agent.mjs` (los nombres
tienen que coincidir).

| Herramienta | Para qué | Frase que la dispara |
| --- | --- | --- |
| `get_next_step` | Siguiente ejercicio, series que faltan y peso sugerido | "¿Qué me toca?" |
| `get_remaining` | Lo hecho y lo pendiente del día | "¿Qué me falta?" |
| `get_replacements` | Reemplazos del mismo músculo | "Está ocupada la prensa" |
| `skip_exercise` | Saltear y volver después | "La dejo para después" |
| `start_rest_timer` | Arrancar el descanso (`useRestTimer`) y avisar al terminar | Automática tras cada serie |
| `get_exercise_history` | Última vez y récord de un ejercicio | "¿Cuánto hice la otra vez?" |
| `get_session_summary` | Resumen con series por músculo | "Dame el resumen" |
| `log_measurement` | Perímetros (brazo, cintura, etc.) | "Cintura ochenta y uno" |
| `log_supplement` | Whey y creatina del día | "Tomé la creatina" |
| `explain_exercise` | Dos frases de técnica desde las notas del ejercicio | "¿Cómo se hace?" |

- [ ] Aviso de criterio: si pide un ejercicio que repite un músculo ya trabajado o que es de otro
      día, `log_sets` devuelve una advertencia y el coach la dice antes de guardar (la lógica ya
      existe en `HoyScreen.tsx`, paso `criteria_warning`; moverla a `utils/`).
- [ ] Novedades del store en plena charla (el usuario cargó algo con botones): mandarlas al agente
      como actualización de contexto para que no pregunte lo que ya está.
- [ ] Creatina: agregar el campo al registro diario (hoy solo hay proteína).

## 7. Fase 5: historial y cambios por músculo (prioridad baja)

Pantalla Cuerpo, sección nueva "Qué cambió".

- [ ] **Tabla de cambios** contra la medición anterior y contra la primera: peso, brazo relajado y
      en tensión, cintura, cadera, muslo máximo y medio, pantorrilla. Ordenada por mayor cambio,
      con flecha y diferencia en cm. Marcar como "sin cambio" lo que esté dentro de 0,5 cm.
- [ ] **Figura del cuerpo** (SVG simple, frente) con cada zona coloreada según cuánto cambió. Tocar
      una zona abre su gráfico en el tiempo (`MiniChart`).
- [ ] **Fuerza por músculo**: cambio del 1RM estimado del ejercicio principal de cada grupo, último
      mes contra el anterior. Los cálculos están en `utils/calculations.ts`.
- [ ] **Línea de tiempo**: mediciones y récords en orden, con la antropometría de 2023 como origen.
- [ ] Talla: una sola medición alcanza; mostrarla en el perfil, no como serie.
- [ ] El coach puede leerlo: herramienta `get_body_changes` ("¿cuánto me creció el brazo?").

## 8. Fase 6: un servicio de AWS en el recorrido (para el hackathon)

- [ ] `POST /api/session-insight` en `server/index.mjs`: al cerrar la sesión, manda el resumen a un
      modelo de Amazon Bedrock y devuelve tres líneas (qué mejoró, qué ajustar, con qué arrancar la
      próxima). Se conecta con `aws amplifygen3 integration connect bedrock`
      (`.claude/skills/aws-amplify/references/integration-aws.md`).
- [ ] El coach lo lee al final de la sesión y queda guardado en la sesión.
- [ ] No mandar al modelo datos personales que no hagan falta.

## 9. Guion de prueba (sirve también para el video)

1. Abrir la app → se ve el botón grande con "Hoy: Superior A".
2. Tocar → el coach saluda por el nombre y propone el primer ejercicio con su peso.
3. "Dale" → empieza la sesión.
4. "Hice nueve con siete y medio, llegué justo" → tarjeta de la serie; el coach dice cuántas faltan.
5. "Está ocupada la máquina de jalón" → ofrece dos reemplazos.
6. Última serie → pregunta del uno al diez y si gustó; anuncia el siguiente.
7. "¿Qué me falta?" → lista corta.
8. "Terminamos" → confirma, pregunta cómo quedó, lee el resumen.
9. Sin conexión → cartel claro y se puede seguir con botones.

## 10. Orden sugerido y cómo pedirlo

| Orden | Fase | Tamaño | Por qué en ese lugar |
| --- | --- | --- | --- |
| 1 | Fase 1, coach proactivo | Chico | Cambia la experiencia casi sin interfaz nueva |
| 2 | Decisión de invitados (sección 2) | Chico | Sin esto los jueces no pueden probar la voz |
| 3 | Fase 2, modo voz | Grande | Es lo que se ve en el video |
| 4 | Fase 3, serie por serie | Mediano | Completa el pitch de "le contás y queda todo" |
| 5 | Fase 4, herramientas | Mediano | De a una; primero `get_next_step` y `get_replacements` |
| 6 | Fase 6, Bedrock | Chico | Suma puntaje de uso de AWS |
| 7 | Fase 5, historial por músculo | Mediano | Lo marcaste como no urgente |

Prompts para Claude Code:

- "Leé docs/09-PLAN-COACH-CONVERSACIONAL.md e implementá la fase 1. Después corré el script del
  agente y probá el saludo en los cuatro estados."
- "Implementá la fase 2 del plan. Mostrame el diseño del modo voz antes de conectar la lógica."
- "Implementá la fase 3. Agregá un test de la traducción de frases a rir y fatigue."

## 11. Riesgos

- **Ruido del gimnasio**: probar con música de fondo; si reconoce mal, sumar más palabras clave al
  agente y la opción de teclado.
- **Costo**: la voz en tiempo real se cobra por minuto. Cortar la conversación tras un tiempo sin
  hablar durante los descansos y retomar al tocar. Revisar el plan de ElevenLabs y el límite por
  usuario de `server/index.mjs`.
- **iPhone**: probar el micrófono y el audio en Safari; suele pedir un toque del usuario para sonar.
- **Datos inventados**: el coach solo confirma lo que la herramienta devolvió como guardado, y cada
  tarjeta tiene "Deshacer".

## 12. Chequeo de suplementos al empezar la sesión (pedido el 20/12/2026)

Objetivo: tener un registro de qué días se tomó creatina y whey protein, sin cargarlo a mano.
Al empezar un entrenamiento, el coach de voz pregunta por hoy y, si quedó sin confirmar, por ayer.

### Comportamiento

1. Al iniciar la sesión (por voz o con el botón "Empezar sesión"), antes del primer ejercicio:
   "¿Ya tomaste la creatina hoy?". Después: "¿Y la proteína?".
2. Si el registro de **ayer** no tiene respuesta para creatina o para whey, pregunta también:
   "Ayer no me confirmaste la creatina, ¿la tomaste?". Solo por lo que falte, no por todo.
3. Solo se mira un día hacia atrás. Los días anteriores sin dato quedan como "sin confirmar";
   se pueden completar en la pantalla Cuerpo.
4. Respuestas válidas: sí, no, "todavía no" (queda pendiente y se vuelve a preguntar al cerrar la
   sesión: "¿Tomaste la creatina al final?"), y "no sé" (queda sin confirmar).
5. No se pregunta dos veces lo ya respondido ese día. Si el usuario lo dice solo ("ya tomé la
   proteína"), se guarda y no se pregunta.
6. Con los botones (sin voz) aparece la misma consulta como dos interruptores en el arranque de
   la sesión, con "Omitir".

### Datos

Tipo nuevo en `src/types/gym.ts` y campo `supplementLogs` en `AppState` (default `[]` en
`normalizeState`):

```ts
type SupplementAnswer = 'yes' | 'no';          // sin valor = sin confirmar
interface DailySupplementLog {
  date: string;                                  // YYYY-MM-DD, hora local
  creatine?: SupplementAnswer;
  whey?: SupplementAnswer;
  wheyScoops?: number;                           // opcional: medidas
  confirmedAt?: string;                          // cuándo se respondió
  source: 'voice' | 'buttons' | 'manual';
}
```

- Un registro por fecha. Responder de nuevo pisa el valor de ese suplemento, no el del otro.
- El `wheyTiming` de la sesión (antes, después, ambos, no) se mantiene; al guardarlo se actualiza
  también `whey` del día.
- El whey que se usa trae creatina: en Perfil, un ajuste "mi proteína incluye creatina". Con eso
  activado, responder "sí" al whey marca también la creatina, y el coach pregunta una sola cosa.

### Archivos a tocar

| Archivo | Cambio |
| --- | --- |
| `src/types/gym.ts` | Tipos de arriba; `profile.wheyIncludesCreatine?: boolean` |
| `src/store/useGymStore.ts` | `logSupplement(date, patch, source)`; `supplementLogs` en `normalizeState` y en la sincronización |
| `src/voice/coachContext.ts` | Variables `supplements_today` y `supplements_yesterday_missing` para el saludo |
| `src/voice/clientTools.ts` | Herramienta `log_supplement` (`day`: `today` o `yesterday`; `creatine`, `whey`: `yes`/`no`); `get_today_context` devuelve qué falta confirmar |
| `scripts/create-voice-agent.mjs` | Declarar `log_supplement`; regla en el prompt: preguntar al empezar, y por ayer solo si falta. Volver a correr `npm run voice:agent` |
| `src/screens/HoyScreen.tsx` | Los dos interruptores al empezar sin voz; recordatorio al cerrar si quedó "todavía no" |
| `src/screens/CuerpoScreen.tsx` | Calendario de las últimas 4 semanas: tomado, no tomado, sin confirmar; racha actual |
| `scripts/push-sessions.mjs` | Sumar `supplementLogs` por fecha |

### Listo cuando

- Al empezar una sesión con el registro de ayer vacío, el coach hace hasta cuatro preguntas cortas
  (creatina y whey de hoy, creatina y whey de ayer) y no repite ninguna.
- Al empezar otra sesión el mismo día, no pregunta nada.
- La pantalla Cuerpo muestra los días tomados, no tomados y sin confirmar.

Prompt para Claude Code: "Implementá la sección 12 de docs/09-PLAN-COACH-CONVERSACIONAL.md y
corré `npm run voice:agent` al terminar".

## 13. Agenda de preguntas y mediciones (el coach pregunta, el usuario no recuerda)

Desarrolla el principio de la sección 0. La app mantiene una lista de datos "vencidos" y el coach
los va pidiendo en el momento que corresponde, de a uno.

### Reglas de las preguntas

- **Una pregunta, un dato.** "¿Con cuánto peso?" y no "contame cómo fue la serie".
- **Con respuesta cerrada siempre que se pueda:** sí o no, un número, una de tres opciones. En
  pantalla aparecen como botones; por voz se contestan con una palabra.
- **Ofrecer el valor probable:** "¿Con 30 como la última vez?" se contesta con "sí".
- **Nunca preguntar lo que ya se sabe** ni lo que el usuario acaba de decir.
- **Máximo tres preguntas seguidas** fuera de la carga de series; el resto espera al próximo
  momento libre (un descanso o el cierre).
- **Se puede decir "después" o "no sé":** el dato queda pendiente o sin confirmar y no se insiste
  más de una vez por sesión.
- **Confirmar en una frase** lo que se guardó, con el número.

### Qué pregunta y cuándo

| Momento | Pregunta | Dato que guarda | Frecuencia |
| --- | --- | --- | --- |
| Al empezar la sesión | ¿Tomaste la creatina? ¿Y la proteína? | Suplementos de hoy | Cada sesión |
| Al empezar la sesión | Ayer no me confirmaste la creatina, ¿la tomaste? | Suplementos de ayer | Solo si falta |
| Al empezar la sesión | ¿Comiste algo antes de venir? | `ateBefore` | Cada sesión |
| Al empezar la sesión | ¿Cómo dormiste, del uno al diez? | `sleepQuality` | Cada sesión |
| Después de cada serie | ¿Cuántas hiciste? ¿Con cuánto? | Repeticiones y peso | Solo lo que no dijo |
| Después de cada serie | ¿Te quedaba alguna más? | `rir` y `fatigue` | Solo si no lo dijo |
| Al terminar cada ejercicio | Del uno al diez, ¿cuánto te costó? | `effort` | Cada ejercicio |
| Al cerrar la sesión | ¿Cómo quedaste, del uno al diez? | `exhaustion` | Cada sesión |
| Al cerrar la sesión | ¿Llegaste a la proteína hoy? | Registro de proteína | Cada día de entrenamiento |
| Al abrir la app un día sin sesión | ¿Tomaste la creatina hoy? | Suplementos | Días de descanso |

### Agenda de mediciones (la app avisa cuándo toca)

La app calcula qué medición está vencida y el coach lo dice al empezar o al cerrar la sesión:
"Hace quince días que no te medís la cintura. ¿La medís mañana a la mañana?".

| Medición | Cada cuánto | Cómo | Aviso |
| --- | --- | --- | --- |
| Peso corporal | 3 mañanas por semana | En ayunas, después del baño; se usa el promedio semanal | "Esta semana tenés un solo pesaje" |
| Cintura y brazo (relajado y en tensión) | Cada 2 semanas | A la mañana, lado derecho | "Toca cinta: cintura y brazo" |
| Todos los perímetros | Cada 4 semanas | Los siete del protocolo, a la mañana | "Toca la medición completa del mes" |
| Fotos (frente, perfil, espalda) | Cada 4 semanas | Misma luz y lugar | Junto con la medición completa |
| Talla | Una vez | Descalzo, contra la pared | No se repite |
| Antropometría con profesional | Cada 3 a 6 meses | Pliegues y diámetros | "Ya pasaron tres meses de la última" |
| Dominadas (máximo de repeticiones) | Cada 2 semanas | Un intento, descansado | Al empezar un día de tren superior |

- Las frecuencias son valores por defecto, editables en Perfil.
- Una medición tomada fuera de protocolo (de noche, sin ayuno) se guarda igual, marcada, y no
  reinicia el aviso.
- El coach explica el porqué en una frase cuando avisa: la cintura dice si lo que subió es grasa;
  el brazo, si es músculo.
- Avisos fuera de la app (notificación en el celular a la mañana del día que toca): etapa
  posterior; necesita permiso de notificaciones.

### Cómo se ve al entrar: pantalla Hoy (pedido el 20/12/2026)

Al abrir la app, la primera pestaña muestra dos bloques, en este orden, antes que cualquier otra
cosa:

1. **Recordatorios** (solo si hay algo vencido). Una tarjeta por dato, como mucho dos a la vez;
   si hay más, "y 2 más". Cada tarjeta dice qué falta y desde cuándo, y se resuelve ahí mismo:
   - "Hace 3 días que no te pesás" → campo de peso con más y menos, y botón Guardar.
   - "Ayer no confirmaste la creatina" → botones Sí y No.
   - "Toca cinta: cintura y brazo" → botón "Medir ahora" que abre la carga de Cuerpo.
   - Botón "Después" en todas: la esconde hasta el día siguiente.
2. **Hoy toca**. Una tarjeta con el día que corresponde ("Hoy toca piernas · Inferior B"), los
   primeros tres ejercicios con su peso, cuántos días pasaron desde la última sesión de ese grupo
   y el botón principal para empezar (con voz o con botones). Si hoy conviene descansar, lo dice:
   "Hoy toca descanso: entrenaste 3 días seguidos".

La tarjeta "Hoy toca" se despliega al tocarla (pedido el 20/12/2026): cerrada muestra los tres
primeros ejercicios y "+ 4 más"; abierta muestra la **lista completa**, en el orden en que se van
a hacer, con una fila por ejercicio:

- nombre y músculo;
- series × repeticiones objetivo y peso sugerido para hoy;
- lo que se hizo la última vez ("la vez pasada: 3 × 12 con 35 kg, esfuerzo 5");
- marca de hecho, en curso o pendiente si la sesión ya empezó.

Tocar una fila abre el detalle del ejercicio (técnica, historial y reemplazos). Desde la lista se
puede cambiar el orden arrastrando y saltear uno. El estado abierto o cerrado se recuerda.
Con otro día elegido en Rutina, la misma tarjeta muestra la lista de ese día.

Umbrales por defecto para que aparezca un recordatorio:

| Dato | Aparece cuando |
| --- | --- |
| Peso | Pasaron 3 días sin un pesaje |
| Creatina o whey de ayer | Ayer quedó sin confirmar |
| Cintura y brazo | Pasaron 14 días |
| Medición completa y fotos | Pasaron 28 días |
| Sueño de anoche | Hay sesión hoy y no se cargó |
| Datos "a confirmar" de una sesión | Quedaron series sin confirmar en la última sesión |

El coach de voz usa la misma lista: lo que se ve en las tarjetas es lo que pregunta al empezar.

### Datos y archivos

| Archivo | Cambio |
| --- | --- |
| `src/utils/agenda.ts` (nuevo) | `getDueItems(state, hoy)`: devuelve la lista de preguntas y mediciones vencidas, con prioridad. Función pura, con tests |
| `src/types/gym.ts` | `profile.measurementSchedule` con las frecuencias; `pendingAnswers` para lo contestado con "después" |
| `src/voice/coachContext.ts` | Pasa al agente los tres primeros ítems vencidos |
| `src/voice/clientTools.ts` | `get_due_items`, `snooze_item`; las herramientas de carga marcan el ítem como resuelto |
| `scripts/create-voice-agent.mjs` | Reglas de las preguntas en el prompt |
| `src/screens/HoyScreen.tsx` | Tarjeta "Te falta" con los mismos ítems, para usar sin voz |
| `src/screens/CuerpoScreen.tsx` | Próxima fecha de cada medición |

### Listo cuando

- Durante una sesión completa el usuario no inicia ningún dato por su cuenta y al cerrar quedan
  guardados: suplementos, comida previa, sueño, cada serie con su reserva, esfuerzo por ejercicio
  y agotamiento.
- Con la última medición de cintura de hace más de 14 días, el coach lo avisa sin que se lo pidan.
- Ninguna pregunta se repite dentro de la misma sesión.

Prompt para Claude Code: "Implementá las secciones 12 y 13 de
docs/09-PLAN-COACH-CONVERSACIONAL.md, empezando por `src/utils/agenda.ts` con sus tests".
