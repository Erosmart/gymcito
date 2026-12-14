# Pulsera y balanza

Nada de esto está implementado. En la landing figuran como "Próximamente".

## Pulsera Xiaomi (ritmo cardíaco)

Lo que existe hoy: un programa tuyo en la PC que expone los datos de la pulsera en
`http://127.0.0.1:8765` (`/api/latest`, `/api/recent`, `/api/history`, `/api/series`, `/api/stats`,
`/api/daily`). Solo lectura y solo en esa computadora.

Lo que se vio en los datos del 7/12: el movimiento se guarda minuto a minuto y es confiable; el
pulso tenía una lectura cada 5 minutos, que no alcanza para ver el esfuerzo de una serie.

Problemas a resolver:

- [ ] **La app desplegada no llega a `127.0.0.1` de tu PC desde el celular.** Hace falta que algo
      empuje los datos a la nube: un script en la PC que lea la API local y haga
      `POST /api/devices/heart-rate` al backend cada tanto.
- [ ] Subir la frecuencia de medición de la pulsera (1 minuto o modo entrenamiento).
- [ ] Tabla `heart_rate_samples` (user_id, time, bpm, movement, source) y cruce con
      `logged_sets.logged_at` para mostrar el pulso de cada serie.
- [ ] `Session.externalMetrics` y `BodyMeasurement.externalMetrics` ya existen en los tipos como
      punto de extensión.
- [ ] Qué mostrar: pulso en reposo por día, pulso máximo por sesión, recuperación entre series.
      En musculación la lectura de muñeca falla al apretar el agarre: presentarlo como dato
      orientativo.
- [ ] Para el hackathon, un visitante no tiene tu pulsera: preparar datos de ejemplo o un modo demo.

## Balanza

Falta definir **qué balanza es** (marca y modelo) y cómo saca los datos. Caminos posibles, a
investigar según el modelo:

- [ ] Web Bluetooth desde el navegador (solo Chrome en Android y escritorio; no iPhone).
- [ ] Exportar desde la app del fabricante (archivo o sincronización con otra plataforma de salud)
      e importar en Cuerpo.
- [ ] Carga manual, que ya existe en la pantalla Cuerpo.

## Orden sugerido

1. Importador manual de un archivo de pulso (CSV o JSON) en la pantalla Progreso: demuestra la
   función sin depender de hardware.
2. Script de sincronización desde la PC.
3. Balanza, cuando se sepa el modelo.
