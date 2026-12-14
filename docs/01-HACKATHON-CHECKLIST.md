# Checklist del hackathon "Amplify Your Ideas"

Fuente: página del hackathon en builder.aws.com. Las reglas completas (pestaña Rules) no se
pudieron leer de forma automática: **leelas vos**, sobre todo los tres puntos marcados abajo.

## Verificar en las reglas antes de invertir más tiempo

- [ ] **Argentina es elegible.** La página dice que algunos países no pueden participar y no los lista.
- [ ] **"Original work: no publicada antes".** Si llegaste a subir la versión anterior a Railway o a
      otro lado con URL pública, fijate si eso cuenta como publicada.
- [ ] **Qué vale como prueba de la skill.** Pide "prueba de que la skill de Amplify se instaló en el
      AWS Agent Toolkit y se usó". Guardá capturas del comando de instalación y de Claude Code
      usándola (ver abajo) hasta saber el formato exacto.
- [ ] **"Built on the Amplify free tier".** Confirmar si servicios aparte (Bedrock, Transcribe) están
      permitidos y cómo se informa el costo.

## Preparar la máquina (una sola vez)

1. Crear la cuenta de AWS y el perfil en builder.aws.com; anotarse en el hackathon.
2. Instalar Node.js 24 LTS (el build de Amplify corre en Node 24; local alcanza con 22.12 o más).
3. Instalar o actualizar AWS CLI v2 y comprobar: `aws amplifygen3 help` (tiene que listar `create` y `deploy`).
4. Iniciar sesión: `aws login`, y comprobar con `aws sts get-caller-identity`.
5. Instalar la skill con el comando oficial y **sacar captura de la salida**:
   `aws agent-toolkit add-skill --skill-name aws-amplify`
6. Reiniciar Claude Code. (El proyecto ya trae una copia en `.claude/skills/aws-amplify/`.)
7. Para correr el backend en local hace falta Docker Desktop abierto. Sin Docker se puede trabajar
   contra el backend de `preview` en la nube.

## Requisitos de la entrega

| Requisito | Estado | Nota |
| --- | --- | --- |
| Skill de Amplify instalada y usada | Pendiente | Capturas + mencionarlo en el artículo y el video |
| App desplegada en Amplify (plan gratuito) | Pendiente | `aws amplifygen3 deploy`, después `--env production` |
| App en vivo en URL pública durante el jurado | Pendiente | Semanas del 18/1 al 8/2: no borrar ni pausar |
| Repo de GitHub con código y README | Pendiente | `git init`, repo público; el `.gitignore` ya excluye PDFs |
| Video demo de menos de 3 minutos | Pendiente | Mostrar la app andando, empezar por el problema |
| Artículo de 500+ palabras | Pendiente | Resumen, por qué importa, momento "aha", un tip, qué aprendiste, costo de correrla |
| Etiqueta de categoría en Builder Center | Pendiente | Sugerida: `#daily-life-enhancement` |
| Trabajo original | Verificar | Ver arriba |

## Cómo se puntúa (25 % cada uno)

- **Innovación técnica:** uso creativo de Amplify y otros servicios de AWS. Suma: Postgres con
  seguridad por fila, asistente con Bedrock, voz con Transcribe.
- **Calidad y ejecución:** UI prolija y responsive, manejo de errores, repo ordenado, README que
  permita correr el código.
- **Utilidad e impacto:** nombrar un usuario concreto y mostrar el problema. El tuyo es real: retomar
  el gimnasio, no saber con qué peso seguir, querer ver si el esfuerzo rinde.
- **Narrativa:** artículo y video claros, con un "aha" honesto.

## Material para el artículo que ya existe

- Historia real: un mes de sesiones dictadas por chat mientras entrenabas, que terminaron siendo los
  requisitos de la app (máquina ocupada, orden libre, peso distinto por serie).
- `Plan app gimnasio.md` tiene el diagnóstico y las decisiones de diseño (no se sube al repo).
- Anotá los momentos "aha" a medida que aparezcan; después cuesta acordarse.
