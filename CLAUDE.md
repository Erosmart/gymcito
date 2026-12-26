# Gymcito

App web para registrar entrenamiento de gimnasio (series, esfuerzo, peso corporal, medidas,
proteína). Se presenta al hackathon "Amplify Your Ideas" de AWS (entrega: 15/1/2027).

**Antes de tocar nada leé `docs/00-EMPEZAR-ACA.md`**: dice qué está hecho, qué falta y en qué orden.

## Stack

- Vite 6 + React 19 + TypeScript estricto. Sin router: `src/App.tsx` decide landing → onboarding → app.
- Estado en `src/store/useGymStore.ts`, guardado en `localStorage` (todavía no hay backend).
- Datos iniciales en `src/data/json/*.json`, un archivo por futura tabla.
- Estilos: `src/styles/tokens.css` (variables) + `global.css`. Sistema "oncopath" de FractaChain
  (rama `macroupdate`): canvas claro, cards blancas con línea fina, panel en gradiente cielo →
  durazno → manteca, tinta navy, Inter Tight, numerales grandes y livianos; variante oscura en
  `html.dark`. Colores como canales RGB (`rgb(var(--ink) / 0.1)`). Preferencia en `localStorage`
  `gymcito_theme` (`src/theme.ts`, aplicada antes del pintado en `index.html`); fondo en
  `src/components/Atmosphere.tsx`; kit en `src/components/kit/`.
- Técnica de ejercicios: `src/exercise3d/` (figura 3D con three.js, una demo por ejercicio en
  `demos.ts`) y textos en `src/data/technique.ts` (español) y `technique.en.ts` (inglés), con la clave
  de `exercises.json`. Si agregás un ejercicio, agregá los tres, sus nombres de búsqueda en
  `src/data/exerciseSearch.ts` y, si usa indicaciones nuevas, `src/exercise3d/cues.en.ts`. Cómo regenerar la figura y revisar poses: `scripts/exercise3d/README.md`.
- Despliegue: AWS Amplify Gen 3 (`amplify.jsonc`, CLI `aws amplifygen3`). Usá la skill `aws-amplify`
  de `.claude/skills/` para todo lo de Amplify; no mezcles comandos de Gen 2 (`npx ampx`).

## Comandos

- `npm run dev` — desarrollo en http://localhost:5173
- `npm run build` — chequeo de tipos + build a `dist/`. Tiene que pasar antes de cada deploy.
- `npm start` — sirve `dist/` con `server.js` (solo para probar el build local; Amplify no lo usa).

## Reglas del proyecto

- Idioma de la interfaz: español rioplatense (vos). La landing y el onboarding también están en
  inglés (`src/landing/copy.ts`); el resto de la app todavía no.
- Los números de peso y repeticiones van sobre fondo sólido de alto contraste, no sobre vidrio.
- Botones grandes, uso con una mano, sin teclado durante la sesión.
- No prometer en la interfaz lo que no existe: lo no implementado lleva la etiqueta "Próximamente".
- Si agregás sesiones o ejercicios a los JSON, subí `SEED_VERSION` en `src/data/seedData.ts`.
- Los PDF y `Plan app gimnasio.md` son documentos personales: no se suben al repo ni a Amplify.
- Deploy a `production`, borrar apps o datos: siempre preguntar antes.
