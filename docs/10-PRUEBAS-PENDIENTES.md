# Pruebas pendientes

Los cambios del 26/12/2026 se hicieron leyendo el código: pasaron el chequeo de tipos, pero no se
probaron en la app. Esta es la lista para probarlos, de lo más importante a lo menos.

## 1. No perder datos

- [ ] Cargar 2 series, cambiar el peso de la tercera sin guardar, ir a Progreso, volver y recargar:
      la serie a medio cargar sigue ahí y las otras dos no se duplicaron.
- [ ] Sin señal: cargar una serie en el teléfono. En la computadora corregir otra serie de la misma
      sesión. Volver a tener señal: quedan los dos cambios.
- [ ] Dos pestañas abiertas: lo cargado en una aparece en la otra.
- [ ] Cerrar sesión y volver a entrar: está todo.
- [ ] Perfil → importar un archivo que no es de Gymcito (lo rechaza) y un respaldo real (muestra qué
      trae y pide confirmar).

## 2. Entrenar

- [ ] Escribir un peso con coma ("42,5") y tocar Guardar sin cerrar el teclado.
- [ ] A mitad de un ejercicio empezar otro desde "¿Qué me falta?" y después terminar la sesión.
- [ ] Deshacer y borrar series dentro de un circuito.
- [ ] Terminar una sesión que quedó abierta desde ayer: la duración llega hasta la última serie.
- [ ] Progreso → sesión terminada: agregar una serie y agregar un ejercicio que falta.

## 3. Cuenta

- [ ] "¿Olvidaste tu contraseña?": llega el correo y el enlace deja elegir otra, con y sin sesión
      iniciada. Un enlace ya usado lo avisa.
- [ ] "Empezar ahora" abre crear cuenta; "Entrar" abre iniciar sesión.
- [ ] "Atrás" del teléfono en el onboarding vuelve a la pregunta anterior.

## 4. Resto

- [ ] Ejercicios: buscar "jalon", "gemelos", "leg curl".
- [ ] En inglés: la técnica de un ejercicio y las indicaciones de la demostración 3D.
- [ ] Cuerpo: cargar solo el peso, agregar una foto y borrarla (la medición queda).
- [ ] Teléfono chico y modo oscuro: Hoy, Perfil y registro.

## 5. Coach (después de publicar y correr `npm run voice:agent`)

- [ ] Una serie, "otra igual", "no, eran ocho", deshacer y terminar.
- [ ] "Hoy piernas" elige un día de piernas.
- [ ] Tocar el micrófono y cambiar de pestaña mientras conecta: el micrófono se apaga.
