# Frontend pendiente

Ordenado por impacto para el jurado. Cada punto dice qué archivo tocar.

## 1. Landing: secciones que faltan

Archivo: `src/landing/LandingPage.tsx`, textos en `src/landing/copy.ts`, estilos en `landing.css`.

- [ ] **Captura real de la app en el hero** (pantalla Hoy cargando una serie). Hoy el hero es solo texto.
- [ ] **Sección "Mirá tu progreso"** con un gráfico de ejemplo (reusar `components/MiniChart.tsx`).
- [ ] **Sección de dispositivos** cuando existan las integraciones; por ahora quedan como "Próximamente".
- [ ] **Preguntas frecuentes**: ¿mis datos son privados?, ¿funciona sin conexión?, ¿es gratis?
- [ ] **Pie**: enlace al repo, al artículo y créditos del hackathon.
- [ ] Metadatos para compartir en `index.html` (`description`, Open Graph, imagen).
- [ ] El `<title>` y el `lang` de `index.html` están fijos en español.

## 2. Idioma

- [ ] La app por dentro está solo en español. Los jueces leen inglés: llevar los textos de las cinco
      pantallas al mismo esquema de `copy.ts` (empezar por Hoy y Progreso, que son las del video).
- [ ] Botón de idioma dentro de la app (hoy solo está en la landing). Se guarda en `profile.language`.

## 3. Onboarding y perfil

Archivo: `src/landing/Onboarding.tsx`.

- [ ] Hoy el peso del onboarding se guarda en `profile.weightKg` pero **no crea una medición**. Crear
      también un `BodyMeasurement` con la fecha del día para que aparezca en Cuerpo.
- [ ] Pedir objetivo (ganar músculo, bajar grasa, mantener) y días por semana; hoy está fijo.
- [ ] Calcular la meta de proteína desde el peso (1,6 a 2,2 g por kg) en vez de 100 a 140 fijo.
- [ ] Pantalla de perfil para editar estos datos después y para volver a ver la landing.
- [ ] Con el backend: el onboarding va después de registrarse (`03-BACKEND-AMPLIFY.md`).

## 4. Escala de esfuerzo

Hecho: paso `rate_effort` en `HoyScreen.tsx`; guarda `effort` (1 a 10) y `enjoyment` en `SessionBlock`.

- [ ] **Mostrarla**: en el resumen de la sesión, en el historial del ejercicio (Ejercicios) y un
      gráfico de esfuerzo promedio por sesión en Progreso.
- [ ] **Usarla en la sugerencia de peso** (`computeExerciseSuggestion` en `utils/calculations.ts`):
      esfuerzo 5 o menos con todas las repeticiones → subir aunque no esté al tope.
- [ ] Marcar ejercicios con "no me gustó" repetido y ofrecer el reemplazo (`replacementIds`).
- [ ] Las sesiones viejas de los JSON no tienen `effort`: es esperado.

## 5. Sesiones cargadas por chat: datos a confirmar

Las sesiones del 8, 10 y 11/12 en `src/data/json/sessions.json` tienen series con `toConfirm: true`.
La app las lista en Progreso. Lo que falta confirmar:

- 8/12: si el press militar fue en máquina o con mancuernas; repeticiones de jalón (series 1 y 2) y
  de remo (serie 2, y si hubo tercera); press francés y fondera sin anotar.
- 10/12: repeticiones de la última serie de Smith; segunda serie de abductor.
- 11/12: si las elevaciones laterales fueron con polea; tipo de fondera y sus series; curl de muñeca.

## 6. Detalles conocidos

- [ ] El peso "por lado" (discos, barra) se guarda como número suelto con una nota. Agregar al
      ejercicio un campo `weightMode: 'total' | 'per_side'` y mostrarlo en la carga.
- [ ] Con mancuernas de menos de 10 kg la sugerencia sube de a 1,5 kg (7,5 → 9), y esas mancuernas
      no existen. Usar saltos reales: 2,5 kg.
- [ ] Rutina propuesta: agregar el día de glúteo (hip thrust) y los ejercicios de antebrazo que ya
      están en el catálogo.
- [ ] Registro diario de creatina (sí o no), al lado del de proteína: el pitch lo promete.
- [ ] Sin pruebas automáticas. Mínimo: tests de `utils/calculations.ts`.
- [ ] Accesibilidad: revisar foco visible y contraste de los textos `text-muted` sobre vidrio.
