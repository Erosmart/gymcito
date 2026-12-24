# Pitch y material para el artículo

Notas dictadas el 14/12/2026 para el artículo (500+ palabras) y el video demo del hackathon.
Está en tus palabras, ordenadas. Falta pasarlo a inglés y darle forma final.

## El momento "aha"

En 2023 fui al gimnasio en serio: me hice estudios, fui a la nutricionista y me tomó las mediciones
antropométricas. La meta era subir medio kilo de músculo por mes. Según ella subí un kilo: el doble
de la meta. Después dejé el gimnasio y no volví.

Lo que me quedó es que **uno es lo que mide**. Si no sabés por qué progreso pasaste, no podés saber
dónde estás, dónde estuviste ni qué lograste. Cuando retomé en diciembre de 2026, lo único que me
permitió comparar fue ese informe de 2023: sin esos números no hubiera sabido que el brazo estaba
igual y que lo que había crecido era la cintura.

## El problema

Quien quiere ganar músculo necesita registrar entrenamiento, alimentación y medidas del cuerpo
durante meses. Anotarlo es tedioso, así que casi nadie lo sostiene, y sin registro no hay forma de
saber qué funcionó.

## La propuesta

- **Mirada de ingeniería:** ganar músculo como un problema de optimización. Más resultado, en menos
  tiempo y a menor costo, con mejor alimentación.
- **Basado en evidencia:** las recomendaciones de entrenamiento siguen lo que dicen los estudios
  (series cerca del fallo, frecuencia, progresión de cargas, proteína diaria).
- **No invasiva:** le vas contando lo que hiciste mientras entrenás y no tenés que anotar nada en
  ningún lado. La IA lo ordena sola en datos estructurados (JSON).
- **Control de la alimentación:** qué días tomaste whey protein, qué días creatina, si llegaste a
  la proteína del día.
- **Datos precisos del cuerpo:** peso, talla y perímetros, para ver cuánto creció cada músculo y
  desde dónde partió.
- **Conectada:** importa datos de servicios y dispositivos externos (pulsera, balanza) y los guarda
  a lo largo del tiempo.

## Usuario concreto

Alguien como yo: retoma o empieza el gimnasio, quiere ganar masa muscular rápido y quiere saber con
números si lo que hace está funcionando.

## Antes de publicarlo: que lo que se dice sea cierto

| Afirmación | Estado hoy | Qué hacer |
| --- | --- | --- |
| "Subí 1 kg de músculo en un mes, el doble de la meta" | Es lo que te dijo la nutricionista; los dos PDF de enero 2023 son anteriores y no lo muestran | Contarlo como lo que ella te dijo, o buscar el informe del control siguiente |
| "Le contás y la IA lo organiza en JSON" | Así se cargaron tus sesiones de diciembre, por chat. Dentro de la app todavía se carga con botones | Implementar la voz (`04-VOZ-Y-ASISTENTE.md`) o contarlo como el origen de la app |
| "Basada en estudios científicos" | Las reglas de sugerencia de peso siguen esos principios, pero la app no cita ninguna fuente | Agregar las referencias en la app o en el artículo |
| "Controla whey y creatina por día" | Hay registro de proteína diaria y de whey por sesión; creatina no | Agregar el registro diario de creatina (`02-FRONTEND-PENDIENTE.md`) |
| "Se conecta a servicios externos" | No implementado; en la landing figura "Próximamente" | Implementar al menos la importación de pulso (`05-DISPOSITIVOS.md`) o decir que es lo que sigue |

## Idioma

La página del hackathon y los jueces son de AWS y está todo en inglés. Las reglas completas no se
pudieron leer: confirmar ahí si exigen inglés. Mientras tanto, preparar artículo y video en inglés.

## Estructura sugerida del video (menos de 3 minutos)

1. El problema y la historia de 2023 (20 s).
2. Empezar una sesión y cargar una serie (40 s).
3. Escala de esfuerzo y sugerencia de peso para la próxima vez (30 s).
4. Progreso y medidas contra 2023 (30 s).
5. Cómo está hecho: Amplify, la skill, base de datos (30 s).
6. Qué aprendí y qué sigue (20 s).

## Respuestas del 24/12/2026 (dictadas, ordenadas)

- **Problema:** la información está desordenada. Anotaba cada ejercicio por separado y en Excel el
  mismo ejercicio terminaba en distintos archivos.
- **Qué se pierde sin registro:** el seguimiento. Un profesor puede decirte qué ejercicio hacer, pero
  sin el peso guardado no hay forma de relacionar lo que hacés con lo que te pasa (causalidad).
- **Solución:** simplificar y consolidar todo en un lugar, para ver de a poco cuánto progresás y
  cuántos kilos levantás.
- **Para quién:** primero, quien empieza de cero. Después, el profesional (nutricionista), que
  necesita esos datos: por eso se guardan las medidas y los estudios antropométricos.
- **Lo que hay que mostrar:** un coach que te asiste mientras entrenás y, si no sabés hacer un
  ejercicio, te lo muestra.
- **Por qué Gymcito:** consolida toda la información: peso, talla, estudios antropométricos y
  entrenamiento. Sueño y pulso también son parte de la idea, pero hoy son "Próximamente": en el
  video y el artículo van como lo que sigue, no como algo que ya anda.
- **Biohackear:** maximizar el rendimiento y la creación de músculo en el menor tiempo posible. Es la
  analogía del ingeniero que maximiza beneficios y minimiza costos (ya está en la landing).
- **Qué cambió para mí:** no tengo que estar anotando ni acordándome de los pesos. Y el dato vale más
  que en un Excel: además de peso y repeticiones guarda el esfuerzo. Dos sesiones pueden decir
  "8 repeticiones", y en una llegué al máximo y en la otra me sobraba.
- **Sin modo demo:** quien la quiere usar se crea una cuenta.
- **Pendiente:** quién aprobó las rutinas y si se lo puede nombrar.
