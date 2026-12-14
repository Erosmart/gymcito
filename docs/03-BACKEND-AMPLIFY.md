# Backend en Amplify Gen 3

Hoy no hay backend: todo vive en `localStorage` (`src/store/useGymStore.ts`) y los datos iniciales
salen de `src/data/json/`. Este documento es el plan para pasarlo a Amplify. Los comandos y reglas
salen de la skill `aws-amplify` (`.claude/skills/aws-amplify/references/backend-*.md`): ante la duda,
manda la skill, no este archivo.

## Paso 0: primer deploy sin backend

```bash
aws amplifygen3 app list              # verifica credenciales
aws amplifygen3 create --name gymcito # usa el amplify.jsonc que ya existe
npm run build                         # tiene que pasar en local
aws amplifygen3 deploy                # entorno preview; la URL sale en la línea "Visit:"
```

`deploy --env production` recién cuando preview esté revisado.

## Paso 1: agregar el backend

```bash
aws amplifygen3 local backend add     # activa el bloque "backend", crea migrations/ y .secrets/
aws amplifygen3 local run             # necesita Docker; levanta Postgres + auth + el dev server
```

Ojo: `local backend add` reescribe `amplify.jsonc` y **borra `spa_fallback`**. Volver a ponerlo.

## Paso 2: tablas

Una migración por tabla (`aws amplifygen3 local migration create --description "..."`). Cada
migración crea la tabla en `public`, da los permisos, activa seguridad por fila y agrega las
políticas con `(select auth.uid())`. Nunca editar una migración ya aplicada.

| Tabla | Sale de | Columnas principales | Quién lee |
| --- | --- | --- | --- |
| `profiles` | `profile.json` | user_id, name, birth_date, height_cm, weight_kg, protein_goal_min/max, language, onboarding_done | Solo el dueño |
| `exercises` | `exercises.json` | id, name, primary_muscle, secondary_muscles[], equipment, measure_type, default_rep_min/max, default_rest_sec, replacement_ids[], notes, owner_id (null = catálogo común) | Catálogo: todos; propios: el dueño |
| `routines` | `routines.json` | id, user_id, name, description, start_date, end_date | Solo el dueño |
| `routine_days` | `routines[].days` | id, routine_id, name, split_group, position | Solo el dueño |
| `planned_exercises` | `days[].exercises` | id, routine_day_id, exercise_id, sets, rep_min, rep_max, target_time_sec, rest_sec, notes, position | Solo el dueño |
| `sessions` | `sessions.json` | id, user_id, date, routine_day_id, name, split_group, start_time, end_time, exhaustion, sleep_quality, ate_before, whey_timing, notes | Solo el dueño |
| `session_blocks` | `sessions[].blocks` | id, session_id, position, mode, rounds, started_at, completed_at, **effort**, **enjoyment** | Solo el dueño |
| `logged_sets` | `blocks[].sets` | id, block_id, exercise_id, set_number, round_number, weight_kg, reps, duration_sec, rir, fatigue, note, logged_at, to_confirm, to_confirm_reason | Solo el dueño |
| `body_measurements` | `measurements.json` | id, user_id, date, weight_kg, perímetros, condiciones, notes | Solo el dueño |
| `protein_logs` | `proteinLogs.json` | user_id, date, reached_goal, note | Solo el dueño |

Notas:

- `reps` tiene que aceptar decimales (hay un 1,5 en dominadas) o redondearse al migrar.
- El `chatLog` de cada sesión se puede guardar como `jsonb` en `sessions` o descartarse.
- Las fotos de Cuerpo hoy son data URLs dentro del estado: pasarlas a S3 (integración `s3`).
- `reference.json` (antropometría 2023, plan alimentario) es personal: tabla `user_documents`
  con `jsonb`, o dejarlo fuera de la versión pública.

## Paso 3: login

- Email y contraseña con el auth incluido en el backend (`backend-auth-signin.md`,
  `backend-page-with-login.md`).
- En `src/App.tsx`, el chequeo `profile.onboardingDone` pasa a ser: sin sesión → landing; con sesión
  y sin perfil → onboarding; con perfil → app.
- En el navegador se usa `createClient(url, publishableKey)` con los valores incrustados al
  compilar (Vite `define` en `vite.config.ts`). Nada que saltee la seguridad por fila va en `VITE_*`.

## Paso 4: cambiar el store

`useGymStore.ts` expone funciones (`startSession`, `appendSetToBlock`, `rateBlock`, ...). Mantener
esa interfaz y cambiar lo de adentro:

- [ ] Capa `src/data/api.ts` con una función por operación, que hable con el Data API.
- [ ] El store carga al iniciar sesión y escribe en la base en cada acción.
- [ ] **Sin conexión**: el gimnasio suele no tener señal. Mantener `localStorage` como copia local y
      cola de escrituras pendientes que se sincroniza al volver la conexión. Es lo más delicado del
      backend; no sacarlo.
- [ ] Borrar `mergeNewSeedData` y `SEED_VERSION` cuando los datos vengan de la base.
- [ ] Script de carga inicial: leer los JSON e insertarlos para tu usuario (semilla o importador
      desde el botón "Respaldo", que ya exporta el estado completo).

## Paso 5: funciones de servidor (cuando haga falta)

Una app Vite es estática: no puede llamar a Bedrock ni a Transcribe desde el navegador, porque las
integraciones de Amplify son solo del lado servidor. Para eso hay que sumar un servidor Node con el
adaptador `@aws-amplifygen3/adapter-nodejs` (`--route /api --static-dir dist`), que sirve el sitio
estático y manda `/api/*` al servidor. Endpoints previstos:

| Endpoint | Para qué |
| --- | --- |
| `POST /api/assistant` | Mensaje del usuario + contexto de la sesión → respuesta del asistente (Bedrock) |
| `POST /api/parse-set` | Frase libre ("3 de 12 con 80 en prensa") → series estructuradas |
| `GET /api/transcribe-url` | URL firmada para el streaming de voz a texto, si se usa Transcribe |
| `POST /api/devices/heart-rate` | Recibir muestras de pulso de la pulsera |

El `server.js` actual es solo un servidor estático de prueba; se puede reemplazar por este.
