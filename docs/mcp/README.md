# MCP de Gymcito para Claude Code

Un servidor MCP local (por stdio) que le deja a Claude Code leer tu cuenta de Gymcito y cargarle
cosas sin abrir la app: la sesión de hoy contada en texto, tu historial viejo de una sola vez, o
el peso de la mañana.

Corre en tu máquina con tus credenciales de AWS, igual que `scripts/import-private-data.mjs`:
busca tu usuario por correo y lee y escribe tu fila de `user_state` firmando como
`service_role`. No pasa por el navegador ni se sube a Amplify (`scripts/mcp` está en
`.amplifyignore`).

## Herramientas

| Herramienta | Qué hace |
| --- | --- |
| `get_summary` | Rutinas con sus días y ejercicios planificados, últimas 10 sesiones con series, última medición y conteos. |
| `list_exercises` | Catálogo de ejercicios (id y nombre) para elegir el correcto. Acepta `query` para filtrar. |
| `add_session` | Guarda una sesión terminada, con la misma forma que una sesión cerrada en la app. |
| `add_sessions_bulk` | Lo mismo para muchas sesiones pasadas. Si una falla, no se guarda ninguna. |
| `add_measurement` | Peso corporal y perímetros de un día (si ese día ya tenía medición, la actualiza). |

Las tres de escritura aceptan `dryRun: true`: no escriben nada y devuelven el diff JSON de lo
que cambiaría. **Pedile siempre a Claude que haga primero el dryRun** y revisá el resultado.

Detalles que conviene saber:

- Los nombres de ejercicios se buscan sin tildes ni mayúsculas, con la misma lógica que la voz.
  Si un nombre es ambiguo o no existe, devuelve los candidatos parecidos. Para crear uno nuevo
  hace falta `allowNewExercise: true` (y `isNew: true` en esa entrada si se parece a otros).
- `routineDayName` ("Superior A", "Día 1") se vincula al día de tu rutina si coincide; "libre"
  guarda una sesión libre.
- No deja cargar dos sesiones con la misma fecha y el mismo día de rutina: para pisarla hay que
  pasar `replace: true`.
- La app guarda el esfuerzo (1 a 10) por ejercicio. Si lo pasás por serie, queda el máximo.
- Si no decís la hora, la sesión arranca a las 12:00; si no decís la duración, se estima en
  2,5 minutos por serie.
- Si tenés una sesión **en curso** en la app para ese día, la rechaza: terminala o descartala antes.
- La escritura usa la misma guarda de `revision` que la app: si otro dispositivo guardó en el
  medio, vuelve a leer y reintenta (hasta 3 veces). Igual, lo más prolijo es no tener la app
  abierta con cambios sin sincronizar mientras cargás desde acá: cuando la app detecta que la
  nube cambió, adopta la versión de la nube.

## Antes de empezar

1. Credenciales de AWS en la máquina: `aws login` (o el perfil que uses; podés poner
   `AWS_PROFILE` en `env`). Son las mismas que usás para desplegar.
2. Tu cuenta tiene que existir y haber entrado **al menos una vez** desde la app. Si no, el MCP
   responde "abrí la app y entrá una vez con tu cuenta".
3. Dependencias instaladas: `npm install` en la raíz del repo.

## Agregarlo a Claude Code

Desde la raíz del repo (`D:\gymcito`):

```powershell
claude mcp add gymcito --scope local `
  -e GYMCITO_EMAIL=tu-correo@ejemplo.com `
  -e AMPLIFY_BACKEND_URL=https://gymcito.backend.amplify.app `
  -e AWS_REGION=us-east-1 `
  -- node scripts/mcp/gymcito-mcp.mjs
```

`--scope local` lo guarda solo para vos en esta carpeta (no queda en el repo). Después abrí
`/mcp` en Claude Code para ver que `gymcito` esté conectado.

Alternativa: copiá `docs/mcp/gymcito.mcp.example.json` como `.mcp.json` en la raíz y poné tu
correo. Ojo: `.mcp.json` es para compartir con el repo, así que **no lo commitees con tu correo**
(o usá `claude mcp add` como arriba, que es más simple).

## Preview o producción

`AMPLIFY_BACKEND_URL` elige el entorno. Si no la ponés, usa producción.

| Entorno | URL |
| --- | --- |
| Producción (por defecto) | `https://gymcito.backend.amplify.app` |
| Preview | `https://source-upload-92d460--gymcito.backend.amplify.app` |

Las cuentas son distintas en cada entorno: tu correo tiene que estar registrado en el que elijas.
Para probar, conviene registrar el MCP dos veces con nombres distintos:

```powershell
claude mcp add gymcito-preview --scope local `
  -e GYMCITO_EMAIL=tu-correo@ejemplo.com `
  -e AMPLIFY_BACKEND_URL=https://source-upload-92d460--gymcito.backend.amplify.app `
  -e AWS_REGION=us-east-1 `
  -- node scripts/mcp/gymcito-mcp.mjs
```

## Ejemplos de pedidos

- "Cargá que hoy hice Superior A: press pecho sentado 3x10 con 40 kg, esfuerzo 8; jalón al pecho
  4x12 con 45 kg, esfuerzo 7, me gustó. Duró 55 minutos. Primero mostrame el dryRun."
- "Ayer (13/12) hice Inferior A a las 19:30: prensa 3x12 con 100, 110 y 120 kg, la última al
  fallo; sentadilla búlgara 3x10 con 10 kg por mano. Hacé dryRun y si está bien guardalo."
- "Te paso mi planilla de noviembre: cargá estas sesiones con add_sessions_bulk, primero en
  dryRun, y avisame qué ejercicios no reconociste."
- "Hoy pesé 72,4 kg en ayunas a la mañana, cintura 80 cm."
- "¿Qué hice las últimas sesiones de Superior B?"

## Probarlo sin tocar ninguna cuenta

Los tests usan una base en memoria (no se conectan a nada):

```powershell
node --test scripts/mcp/test/gymcito-mcp.test.mjs
```

## Archivos

- `scripts/mcp/gymcito-mcp.mjs`: arranque del servidor (stdio).
- `scripts/mcp/lib/core.mjs`: arma sesiones y mediciones con la forma de la app; búsqueda de
  ejercicios portada de `src/voice/matchExercise.ts`; normalización mínima portada de
  `normalizeState` (`src/store/useGymStore.ts`). Si cambian esos archivos o `src/types/gym.ts`,
  revisá este.
- `scripts/mcp/lib/tools.mjs`: herramientas, esquemas y escritura con guarda de revisión.
- `scripts/mcp/lib/amplify-db.mjs`: acceso a `user_state` (lo único que habla con AWS).
