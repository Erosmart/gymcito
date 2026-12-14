# Voz y asistente conversacional

Objetivo: hablarle a la app mientras entrenás ("hice 3 de 12 con 80 en la prensa", "¿qué me falta?")
y que el asistente avise cosas al empezar (por ejemplo: "tenés la pulsera conectada, arranco a
medir el pulso"). Nada de esto está implementado; en la landing figura como "Próximamente".

## Son tres piezas distintas

| Pieza | Qué hace | Opciones |
| --- | --- | --- |
| Voz a texto | Convierte lo que decís en texto | Web Speech API del navegador, Amazon Transcribe, ElevenLabs, Gemini |
| Entender y responder | Convierte el texto en series o en una respuesta | Amazon Bedrock, Gemini |
| Texto a voz (opcional) | El asistente te habla | `speechSynthesis` del navegador, Amazon Polly, ElevenLabs |

## Recomendación

1. **Empezar con la Web Speech API del navegador** (`SpeechRecognition`, idioma `es-AR`). Es gratis,
   no necesita backend ni claves y anda en Chrome de Android y de escritorio. Límites: no funciona
   en Firefox, en iPhone es irregular, y necesita conexión.
2. **Entender la frase con Amazon Bedrock** desde `POST /api/parse-set` (ver
   `03-BACKEND-AMPLIFY.md`, paso 5). Para el hackathon suma usar un servicio de AWS, y Amplify trae
   una integración directa (`aws amplifygen3 integration connect bedrock`). Un modelo chico y barato
   alcanza para extraer ejercicio, series, repeticiones y peso.
3. **Pasar a Amazon Transcribe** solo si la voz del navegador falla en el gimnasio (ruido) o si se
   quiere que funcione en iPhone. Requiere servidor para firmar la conexión.

ElevenLabs y Gemini funcionan, pero son servicios fuera de AWS: verificar en las reglas si se
pueden usar y sumar su costo al que hay que informar en el artículo. **Antes de elegir, revisar
precios y capa gratuita actuales de cada uno**; no están verificados en este documento.

## Cómo encaja en el código

- [ ] `src/voice/useSpeechToText.ts`: hook con `start()`, `stop()`, `transcript`, `listening`,
      `supported`. Si `supported` es falso, el botón de micrófono no se muestra.
- [ ] Botón de micrófono en la pantalla Hoy, junto a "¿Qué me falta?" y "Dame el resumen".
- [ ] `src/voice/parseCommand.ts`: primero reglas simples sin red para lo frecuente ("igual que la
      anterior", "¿qué me falta?", "terminar"); el resto va a `/api/parse-set`.
- [ ] La respuesta de `/api/parse-set` usa el mismo formato que `LoggedSet` y se **muestra para
      confirmar con un toque** antes de guardar. Nunca guardar directo lo que entendió el modelo.
- [ ] El contexto que se manda al asistente: ejercicios del día, última vez de cada uno y lo ya
      cargado en la sesión. No mandar datos personales que no hagan falta.
- [ ] Mensajes al iniciar la sesión (pulsera conectada, comiste antes, qué toca hoy): salen de
      reglas locales, no necesitan modelo.

## Preguntas que el asistente tiene que poder contestar

Salen de lo que preguntaste entrenando: ¿qué me toca ahora?, ¿qué me falta?, la máquina está
ocupada ¿qué hago?, ¿con cuánto peso arranco?, ¿hago otra serie?, dame el resumen.
Las primeras cuatro ya las resuelve la app con botones; la voz es otra forma de llegar a lo mismo.
