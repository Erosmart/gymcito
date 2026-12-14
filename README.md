# Gymcito

A gym training log that measures more than your routine: every set, how hard it felt (1–10 effort
scale), body weight and measurements, and daily protein — and tells you what weight to start with
next time. Built for one-handed use between sets, works offline.

> Built for the AWS **Amplify Your Ideas** hackathon. Category: `#daily-life-enhancement`.

## Run it locally

Requires Node.js 22 or later.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
```

## Deploy to AWS Amplify

Requires the AWS CLI v2 with the `amplifygen3` subcommand and AWS credentials (`aws login`).

```bash
aws agent-toolkit add-skill --skill-name aws-amplify   # Amplify skill for your coding agent
aws amplifygen3 create --name gymcito                  # once; keeps the existing amplify.jsonc
aws amplifygen3 deploy                                 # preview environment
aws amplifygen3 deploy --env production                # public URL
```

## Project layout

| Path | What it holds |
| --- | --- |
| `src/landing/` | Public landing page and onboarding (ES/EN) |
| `src/screens/` | The five app screens: Hoy, Rutina, Ejercicios, Progreso, Cuerpo |
| `src/store/useGymStore.ts` | App state, persisted to `localStorage` |
| `src/data/json/` | Seed data, one JSON file per future database table |
| `amplify.jsonc` | Amplify build settings |
| `docs/` | Roadmap and implementation notes (Spanish) |

## Status

Frontend-only for now. Next: Amplify backend (Postgres + sign-in), voice assistant, wearable
and smart-scale integrations. See `docs/00-EMPEZAR-ACA.md`.

<!-- TODO before submitting: screenshots, live URL, demo video link, cost to run, architecture diagram. -->
