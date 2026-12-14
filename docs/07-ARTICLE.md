# Gymcito: the log I failed to keep the first time

## Overview of the build

Gymcito logs a gym session in the minute between sets: each set’s weight and reps, an effort score from 1 to 10, body weight and circumferences, and whether the day hit a protein goal and a creatine dose. It suggests the next working weight from the last session. The screens are in Spanish and English, built for one hand, and they keep working when the gym has no signal.

The preview is https://preview-akfi--gymcito.amplify.app. Production will be https://gymcito.amplify.app. The code is https://github.com/Erosmart/gymcito. The category is `#daily-life-enhancement`.

I built it in Claude Code with Vite, React, and TypeScript, on AWS Amplify Gen 3: static hosting, email sign-in, and managed Postgres. One table, `user_state`, holds one JSON document per user and a `revision` number. Row level security lets that user touch only their row. The browser keeps a `localStorage` copy, uploads when the network returns, and does not overwrite a newer save from another device. A service worker caches the production build for offline use.

An ElevenLabs voice coach is in progress, behind a small Node `/api` route that only a signed-in user can call, so the vendor key never ships in the page. Personal history stays out of the public repo, in a gitignored `private/` folder. A script on my machine can load it into one account.

[TODO: add two or three screenshots from the preview — a set being logged, the effort scale, and a progress chart. No paper reports, and nothing from `private/`.]

## Why it matters

The person this is for is me, the author. In December 2026 I went back to the gym. The machine I wanted was taken, so the order of the day changed, and the next set was not the same weight as the last. Typing between sets meant I stopped writing, and the month turned into a feeling instead of a record.

I dictated the sessions in chat, between sets, for about a month. Those chats became the requirements: free order, a swap when a station is busy, a different weight on each set, and a place to say how hard it felt. Gymcito is that list, as large buttons.

Training, food, and measurements only help if the record lasts for months. I wanted a log I would still open in week six.

## An honest “aha”

In 2023 I trained seriously. I had lab work done, and a nutritionist took anthropometric measurements. The goal I remember was about half a kilogram of muscle a month. She later told me I had gained about a kilogram, twice that goal. Then I stopped going.

[TODO: confirm the kilogram against the follow-up report. The January 2023 PDFs do not show it. Keep it as what she told you, or use that report’s figures. Do not add numbers from memory.]

What stayed was not the kilogram. You are what you measure. Without a written baseline I cannot tell where I am, where I was, or what changed. When I came back in December 2026, that 2023 report was the only comparison I had. My arm was about where it had been, and what had grown was my waist. The chats on the gym floor were how I tried not to lose the next month.

## A tip that helped

The `aws-amplify` skill is what kept the backend on Amplify Gen 3. I installed it with the AWS Agent Toolkit:

`aws agent-toolkit add-skill --skill-name aws-amplify`

A screenshot of that install, from 14 December 2026, is in `docs/evidencia/`. The toolkit put the skill where Claude Code could use it, and Claude Code is the agent that built this app.

Gen 3 is `amplify.jsonc` and `aws amplifygen3`. Gen 2 is a different project (`amplify/backend.ts`, `npx ampx`), and blog posts mix the two. The skill’s notes for sign-in, migrations, and row level security were the ones that matched: a publishable key in the browser, policies written with `(select auth.uid())`, and secrets set with `aws amplifygen3 var set`, never committed. When a command I remembered disagreed with the skill, I followed the skill.

## What I learned, and what I would do differently

My first sketch was a table per entity. That fights a gym with no signal, where the phone is the copy that has to be right during the set. The app already stored one document in `localStorage`. One Postgres row with that document, plus a `revision` so a second device cannot silently overwrite it, is the sync that fits. I would start there, and split tables only when a query needed its own column.

I would keep personal data out of git from the first commit. The hackathon wants a public repo. A birth date and a month of real sessions do not belong in it. `private/` is ignored by git and by the Amplify upload. `scripts/import-private-data.mjs` writes one account from my machine with my AWS credentials. Row level security keeps that row private. The publishable key cannot read someone else’s document.

I would not call the voice coach finished. December was a chat, not a microphone in the app. ElevenLabs is still in progress, and a heard set should be confirmed with a tap before it is saved. The landing page already promises that assistant. I would take the sentence down until a spoken set is on screen.

[TODO: add one or two sentences, in your own words, about a bug or a dead end that was actually yours. Do not invent time saved, a percentage, or a user count.]

## What it costs to run

The entry is meant to stay on the Amplify free tier: hosting, email sign-in, and managed Postgres. This repo cannot see the account’s plan, and I am not guessing a dollar amount. Cost Explorer bills the whole account, not this app.

[TODO: open the Amplify pricing page, confirm the plan, and paste the figure the form asks for. If it is zero, say so because you saw it.]

ElevenLabs sits outside AWS and is billed by usage. The coach is in progress. No voiced session has been timed, so there is no price in this article.

[TODO: after one real voiced workout, add the minutes and the price shown in that account. Leave the number out until then.]

Someone who taps “try without an account” never calls the database or `/api`. The log stays in the browser.

[TODO: link the demo video when it is uploaded. The shot list is `docs/08-VIDEO-SCRIPT.md`.]
