# Empezar acá

Estado del proyecto al 14/12/2026 y orden sugerido para seguir con Claude Code.
Entrega del hackathon: **15/1/2027, 23:59 PST**.

## Qué está hecho

| Parte | Dónde | Estado |
| --- | --- | --- |
| App de registro (Hoy, Rutina, Ejercicios, Progreso, Cuerpo) | `src/screens/` | Funciona, datos en `localStorage` |
| Landing: hero, "Qué medimos", "Cómo funciona", cierre | `src/landing/LandingPage.tsx` | Hecha, en español e inglés |
| Onboarding: nombre, peso y talla, con "Omitir" | `src/landing/Onboarding.tsx` | Hecho (sin login todavía) |
| Escala de esfuerzo 1 a 10 + "¿te gustó?" al cerrar cada ejercicio | `src/screens/HoyScreen.tsx` (paso `rate_effort`) | Hecha; se guarda en el bloque |
| Datos como JSON, uno por tabla | `src/data/json/` | Hecho, con las sesiones del 5, 7, 8, 10 y 11/12 |
| Config de Amplify | `amplify.jsonc`, `.amplifyignore` | Lista para el primer deploy |
| Skill de Amplify para el agente | `.claude/skills/aws-amplify/` | Copiada del repo oficial |

## Qué falta, en orden

1. **Cuenta y herramientas (lo hacés vos, 20 min):** `01-HACKATHON-CHECKLIST.md`, sección "Preparar la máquina".
2. **Primer deploy a preview:** con el frontend tal cual. Así ya hay URL pública y se prueba el flujo.
3. **Backend en Amplify:** login + base de datos + migrar los JSON. `03-BACKEND-AMPLIFY.md`.
4. **Frontend pendiente:** `02-FRONTEND-PENDIENTE.md`.
5. **Voz y asistente:** `04-VOZ-Y-ASISTENTE.md`.
6. **Pulsera y balanza:** `05-DISPOSITIVOS.md`.
7. **Entregables:** video, artículo, README final. `01-HACKATHON-CHECKLIST.md`.

## Decisiones que tenés que tomar vos

- **Tus datos personales en un repo público.** Los JSON de `src/data/json/` tienen tu nombre, fecha
  de nacimiento, medidas, antropometría y sesiones. El hackathon pide repo en GitHub y app pública.
  Opciones: dejarlos como datos de demo, anonimizarlos (otro nombre y fecha de nacimiento), o
  arrancar la app vacía y que tus datos entren por la base después del login.
- **Qué ve un visitante nuevo.** Hoy cualquiera que entra ve tus sesiones como datos de ejemplo.
  Para los jueces conviene un modo "demo" explícito o un estado vacío con buen onboarding.
- **Nombre de la app.** `gymcito` en `amplify.jsonc` es la URL (`gymcito.amplify.app`) y no se
  puede renombrar después de crearla.
- **Categoría.** El README dice `#daily-life-enhancement`; cambiala si preferís otra.

## Cómo pedirle cosas a Claude Code

Abrí Claude Code en `D:\gymcito` y usá prompts como:

- "Leé docs/00-EMPEZAR-ACA.md y desplegá la app a preview en Amplify."
- "Seguí docs/03-BACKEND-AMPLIFY.md: agregá el backend con login por email y la tabla profiles."
- "Hacé el punto 2 de docs/02-FRONTEND-PENDIENTE.md."

## Plan vigente para la voz

`09-PLAN-COACH-CONVERSACIONAL.md` reemplaza a `04-VOZ-Y-ASISTENTE.md`: la voz ya está implementada con ElevenLabs y ese plan dice cómo pasar de anotador a coach.
