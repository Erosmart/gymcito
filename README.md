# Gymcito

Gymcito is a gym training log for the time between sets. It records every set (weight, reps, rest), how hard the exercise felt on a 1 to 10 scale, body weight and measurements, and whether the day hit a protein goal and a creatine dose. From the last session it suggests the weight to start with next time. The screens are built for one hand, with large controls and no keyboard during a workout, and the app keeps working when the gym has no signal.

It is entered in the AWS **Amplify Your Ideas** hackathon (deadline 15 January 2027). Category: `#daily-life-enhancement`.

| | |
| --- | --- |
| Live app | https://gymcito.amplify.app |
| Code | https://github.com/Erosmart/gymcito |

Built with [Claude Code](https://docs.anthropic.com/en/docs/claude-code) using the `aws-amplify` skill installed through the AWS Agent Toolkit. The install note is in [`docs/evidencia/`](docs/evidencia/README.md).

The interface is Rioplatense Spanish, with an English toggle on the landing page, in onboarding, and inside the app.

## Screenshots

Real captures are not in the repo yet. Replace each row with a picture from the preview URL before the submission.

| Placeholder | What to capture |
| --- | --- |
| [TODO: `docs/screenshots/hoy.png`] | **Hoy**, logging one set: weight and reps on a solid background, rest timer visible |
| [TODO: `docs/screenshots/esfuerzo.png`] | The 1 to 10 effort scale and the “did you like it?” step after an exercise |
| [TODO: `docs/screenshots/progreso.png`] | **Progreso**, estimated 1RM or working weight for one exercise |
| [TODO: `docs/screenshots/cuerpo.png`] | **Cuerpo**, body weight or a circumference against the baseline |
| [TODO: `docs/screenshots/sync.png`] | The same account on a phone and a laptop, with the “Saved to your account” pill |

## Features

- **Hoy.** Start the day’s session, pick an exercise in any order, and swap when a machine is busy. Each set can have its own weight. Big buttons, a rest timer, and a wake lock so the screen stays on. At the end of an exercise: effort from 1 to 10 and whether you liked it. The next-weight suggestion uses that score (a light effort with the planned reps done is a reason to go up). Daily protein (yes/no against a goal of 1.6 to 2.2 g per kg) and creatine (yes/no). Whey timing for the session.
- **Rutina.** The weekly plan, and a way to start a day from it.
- **Ejercicios.** Catalog, history, records, and average effort.
- **Progreso.** Finished sessions can be corrected: edit, delete or add sets and exercises. Charts for working weight, estimated 1RM, and reps, plus session trends for sets, duration, exhaustion, and average effort. A set can be marked with what limited it, including pain, so that note is not lost inside a normal “hard” rating.
- **Cuerpo.** Body weight, circumferences, photos, and the measurement conditions (morning, fasted, and so on).
- **Perfil.** Name, height, goal, training days, language, JSON backup export and import, and sign-out.
- **Account or guest.** Email and password sign-in. “Try without an account” keeps data in that browser only. Google appears only if it is configured on the backend (it is commented out in `amplify.jsonc`).
- **Offline.** A service worker (production builds) caches the app. Writes go to `localStorage` first. When you are signed in, a pending flag is uploaded after the network returns.
- **Voice coach.** An ElevenLabs real-time conversational coach, reached through a small Node `/api` route on Amplify. Only a signed-in user can call it. The December sessions that shaped the app were dictated in chat, not through this route. It saves the set and says back what it saved. Any set can be fixed or deleted afterwards by hand.

Wearable heart rate and a smart scale are marked “Próximamente” on the landing page. They are not implemented.

## Architecture

The browser is the source of truth during a workout. The cloud copy is one JSON document per user.

```mermaid
flowchart TB
  subgraph device [Phone or laptop]
    PWA[React PWA]
    LS[(localStorage copy and pending-sync flag)]
    SW[Service worker]
    PWA --- LS
    SW --- PWA
  end

  subgraph amplify [AWS Amplify Gen 3]
    Host[Static hosting]
    Auth[Email and password sign-in]
    DB[(Postgres user_state\nrow level security\nrevision)]
    API["Node /api\nsigned-in users only\nvoice coach"]
  end

  EL[ElevenLabs conversational voice]

  PWA --> Host
  PWA --> Auth
  PWA --> DB
  PWA --> API
  API --> Auth
  API --> EL
```

`user_state` holds the whole app state (`jsonb`) plus a `revision` integer. A save updates the row only if `revision` is still the one this device last read. If another device wrote first, the two copies are merged by id, so neither one loses logged sets, and the save is retried.

## AWS services

| Service | Role |
| --- | --- |
| Amplify Gen 3 hosting | Builds the Vite app (`npm ci`, `npm run build`) and serves `dist/`, with SPA fallback to `index.html` |
| Amplify managed Postgres | Table `user_state`, created by `migrations/20261214190017_create_user_state.sql` |
| Amplify email sign-in | Email and password, minimum 8 characters, on the same backend |
| Node `/api` on Amplify | Holds the ElevenLabs call so the API key never ships to the browser, and checks that the caller is signed in |

ElevenLabs is not an AWS service. It is called only from that server route.

Gen 2 commands (`npx ampx`, `amplify/backend.ts`) do not apply to this app. Use `aws amplifygen3` and the `aws-amplify` skill.

## Run it locally

Node.js 22.12 or newer is enough on your machine. The Amplify build image uses Node 24. `package.json` allows Node 20 or newer.

```bash
npm install
npm run dev
```

The dev server is http://localhost:5173.

Without `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY`, sign-in is off and the app runs from `localStorage` only. That is a normal way to work on the UI. Amplify injects both values at build time. They are public: the publishable key is the anonymous role, or the signed-in user, and row level security is what protects each row. `vite.config.ts` forwards them into the client. Do not put any other secret in a `VITE_` variable.

`npm run build` type-checks and writes `dist/`. It has to pass before a deploy. `npm start` serves that folder with `server.js` so you can try the production bundle on your machine. Amplify does not use `server.js` as the host.

A local backend (Postgres and auth on your machine) needs Docker Desktop:

```bash
aws amplifygen3 local run
```

The first time, `aws amplifygen3 local backend add` turns on the `backend` block and creates `migrations/` and `.secrets/`. That command rewrites `amplify.jsonc` and drops `spa_fallback`. Put `"spa_fallback": "/index.html"` back before you deploy.

### Voice coach (ElevenLabs)

While training you can talk instead of tapping ("Hice press de pecho, 3 series de 10 con 40 kilos"). An ElevenLabs Conversational AI agent ("Gymcito coach", Rioplatense Spanish) listens, asks only for what is missing, and saves through **client tools** that run in the browser on the same store the buttons use (`src/voice/clientTools.ts`).

- `src/voice/`: `useVoiceCoach` hook, `VoiceCoachButton` (big mic button), exercise matching, agent id.
- `server/index.mjs`: tiny Node server for `/api`. `GET /api/voice/token` requires `Authorization: Bearer <user JWT>` (from `backend().auth.getSession()`), checks it by querying the backend as that user, then returns an ElevenLabs conversation token. The ElevenLabs key never reaches the browser. On Amplify it runs through `@aws-amplifygen3/adapter-nodejs` (see `deploy.build` in `amplify.jsonc`): `/api/*` goes to the server, everything else is served from `dist/`.
- `scripts/create-voice-agent.mjs` (`npm run voice:agent`) creates or updates the agent and its tools. It reads the key from `.env.local` (`ELEVELAB_API_2`) and writes the agent id to `server/voice-agent.mjs` and `src/voice/agentConfig.ts`. The agent is private (needs a signed token) and only accepts the Amplify hosts and `localhost`.
- Secret on Amplify: `ELEVENLABS_API_KEY`, set per environment with `aws amplifygen3 var set ELEVENLABS_API_KEY --secret --env <env>` (value piped on stdin). Production needs it too before its first voice deploy.
- The agent is shared with the live site. When a change touches the tools or the prompt, run `npm run voice:agent` right after the production deploy, not before: the published app has to know the tool first. **Pending:** `edit_set` (fixing or deleting logged sets by voice). `npm run check:edit` tests it.

Local: voice needs sign-in, so run the frontend with the backend variables, plus the API server in a second terminal:

```bash
# terminal 1: the API on http://127.0.0.1:8787 (reads .env.local; give it the same backend URL/key as Vite)
AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... npm run dev:api
# terminal 2: Vite proxies /api to it
npm run dev
```

## Deploy

You need the AWS CLI v2 with the `amplifygen3` command, and a session from `aws login`.

```bash
aws amplifygen3 deploy
```

Without `--env production` the command publishes a preview. The live app is https://gymcito.amplify.app, deployed with `aws amplifygen3 deploy --env production`.

```bash
aws amplifygen3 deploy --env production
```

Run that only after preview looks right. Production is https://gymcito.amplify.app. The name `gymcito` in `amplify.jsonc` is the URL and cannot be renamed after the app exists. Leave the app up through judging (18 January to 8 February 2027).

`aws amplifygen3 create --name gymcito` is how the app was created. Do not run it again against this project.

## Private data import

Real profile, measurements, sessions, and the 2023 reference notes are not in the public repo. They stay in `private/data/` on the author’s machine. Git ignores `/private/`. `.amplifyignore` also excludes `private`, so a deploy never uploads it. The public files in `src/data/json/` are demo data (`isDemo`). A checkout that happens to contain `private/data/` uses those files as the local seed instead of the demo; that folder is never committed.

After the account exists in the app (“Create account” with that email):

```bash
export AMPLIFY_BACKEND_URL="<backend URL of the environment>"
export AWS_REGION=us-east-1
node scripts/import-private-data.mjs --email you@example.com
```

On PowerShell the same variables are `$env:AMPLIFY_BACKEND_URL` and `$env:AWS_REGION`.

The script reads `private/data/profile.json`, `reference.json`, `sessions.json`, `measurements.json`, and `proteinLogs.json`, plus the public exercise and routine catalog. It uses your AWS credentials (`aws login`) to sign as `service_role`, finds the user by email, and upserts that user’s `user_state` row. The JSON does not go through GitHub or through anyone else’s browser. If the account already has a cloud row, the script stops unless you pass `--force`, which replaces it. Sign out and sign in again in the app to load the row. The script prints counts, not the contents. Do not paste that output, or anything from `private/`, into a commit, the article, or the video.

The backend URL is the one Amplify prints for the environment (see `docs/03-BACKEND-AMPLIFY.md`). It is not the site URL.

## Security

- **Row level security** is on for `user_state`. `select`, `insert`, `update`, and `delete` are granted only to `authenticated`, and only where `owner_id` equals `(select auth.uid())`. A visitor without a session has no grant on the table. Deleting the auth user deletes the row.
- **The publishable key is public.** It is embedded at build time. It cannot skip row level security. The service role is not in the browser. The import script is the only place that uses it, and only on a machine that already has AWS credentials.
- **Secrets stay off the client and out of git.** `.env`, `.env.*`, `.secrets/`, and `private/` are gitignored. `amplify.jsonc` holds no keys. Set secrets with `aws amplifygen3 var set NAME value --secret`. The ElevenLabs API key belongs on the `/api` route, not in the Vite bundle.
- **The coach can only touch the signed-in user’s log.** Its tools run in the browser on the same store the buttons use. It repeats back what it saved, and every set can be edited or deleted by hand.

## Cost to run

Hosting, email sign-in, and managed Postgres are Amplify services. This entry is meant to stay on the **Amplify free tier**. Nothing in the repo can see which plan the AWS account is actually on. Confirm that on the [Amplify pricing page](https://aws.amazon.com/amplify/pricing/) and in the account before you quote a number. Do not estimate this app from Cost Explorer: that view is the whole account.

ElevenLabs is billed by usage, outside AWS. There is no usage figure to report yet. A guest who never signs in does not call the database or `/api`.

[TODO: paste the plan name and any non-zero line the submission form asks for, after you have checked the account. Do not invent a dollar amount.]

## Project structure

| Path | What it is |
| --- | --- |
| `src/App.tsx` | Landing, sign-in, onboarding, then the six tabs |
| `src/landing/` | Landing page and onboarding, Spanish and English |
| `src/screens/` | Hoy, Rutina, Ejercicios, Progreso, Cuerpo, Perfil |
| `src/store/useGymStore.ts` | State and the actions the screens call |
| `src/auth/` | Amplify client, email sign-in, cloud sync |
| `src/i18n/appCopy.ts` | In-app copy, Spanish and English |
| `src/data/json/` | Public demo seed and the shared exercise catalog |
| `src/utils/calculations.ts` | Next-weight suggestion, 1RM, effort, protein range |
| `public/sw.js` | Offline cache for production |
| `migrations/` | `user_state` and its row level security policies |
| `scripts/import-private-data.mjs` | One-user upload from `private/data/` (not deployed) |
| `amplify.jsonc` | Gen 3 app, build, auth, SPA fallback |
| `server.js` | Local static server for `dist/` (`npm start`). Not the Amplify host |
| `docs/` | Build notes in Spanish, plus the article and the video script |
| `docs/evidencia/` | Screenshot of the Agent Toolkit skill install |

`private/`, `.env`, `.env.local`, and `.secrets/` are local only. Do not open them into a commit.

## Hackathon checklist

Judging weights each of these at 25 percent: technical innovation, quality and execution, usefulness and impact, narrative. Source notes: `docs/01-HACKATHON-CHECKLIST.md`. The full Rules tab on builder.aws.com still has to be read by the author.

| Requirement | Where it stands |
| --- | --- |
| `aws-amplify` skill installed with the AWS Agent Toolkit and used to build the app | Done in Claude Code. Evidence: `docs/evidencia/` |
| Deployed on Amplify, aimed at the free tier | Preview is live. Confirm the plan in the account. [TODO] |
| Public URL up for judging (18 Jan–8 Feb 2027) | https://gymcito.amplify.app — do not delete or pause it |
| Public GitHub repo and a README that can run the app | https://github.com/Erosmart/gymcito |
| Demo video under 3 minutes, opening with the problem | Script: [`docs/08-VIDEO-SCRIPT.md`](docs/08-VIDEO-SCRIPT.md). [TODO: record and upload] |
| Builder Center article, 500+ words, in English | [`docs/07-ARTICLE.md`](docs/07-ARTICLE.md). [TODO: personal lines and screenshots, then submit] |
| Category tag | `#daily-life-enhancement` |
| Original work, not previously published | [TODO: read the Rules. If an earlier URL existed, decide whether it counts] |
| Author’s country is eligible | [TODO: the Rules page does not list excluded countries in the notes we have] |

## License

MIT. Copyright (c) 2026 the Gymcito authors.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Resumen en español

Gymcito es un registro de entrenamiento para usar con una mano entre series. Anota cada serie, el esfuerzo del 1 al 10, el peso y las medidas del cuerpo, y si el día cumplió la proteína y la creatina. Sin señal sigue andando: guarda en el teléfono y, con cuenta, sincroniza un documento por usuario en Postgres de AWS Amplify, con seguridad por fila. La app está en https://gymcito.amplify.app y el código en https://github.com/Erosmart/gymcito. El entrenador de voz con ElevenLabs está en desarrollo, detrás de una ruta `/api` que solo atiende a quien inició sesión. Los datos personales no están en el repositorio: viven en `private/` y se suben a una sola cuenta con `scripts/import-private-data.mjs`. Categoría del hackathon: `#daily-life-enhancement`. Licencia MIT.
