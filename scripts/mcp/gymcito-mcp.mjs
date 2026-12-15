#!/usr/bin/env node
// Servidor MCP local (stdio) de Gymcito: le deja a Claude Code leer tu cuenta y cargarle
// sesiones, historial y mediciones. Ver docs/mcp/README.md.
//
// Variables de entorno:
//   GYMCITO_EMAIL        correo de tu cuenta de Gymcito (obligatoria)
//   AMPLIFY_BACKEND_URL  backend del entorno (por defecto, producción)
//   AWS_REGION           región del backend (por defecto us-east-1)
//   AWS_PROFILE          opcional, perfil del AWS CLI a usar
//
// Por stdout solo viaja el protocolo MCP: cualquier mensaje para humanos va a stderr.
import { readFileSync } from 'node:fs';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { createAmplifyDb } from './lib/amplify-db.mjs';
import { TOOL_DEFINITIONS, createToolHandlers, runTool } from './lib/tools.mjs';

const DEFAULT_BACKEND_URL = 'https://gymcito.backend.amplify.app';

const url = (process.env.AMPLIFY_BACKEND_URL || DEFAULT_BACKEND_URL).replace(/\/+$/, '');
const email = process.env.GYMCITO_EMAIL?.trim() || '';
if (!process.env.AWS_REGION && !process.env.AWS_DEFAULT_REGION) process.env.AWS_REGION = 'us-east-1';

function loadSeedExercises() {
  try {
    return JSON.parse(readFileSync(new URL('../../src/data/json/exercises.json', import.meta.url), 'utf8'));
  } catch {
    return [];
  }
}

const handlers = createToolHandlers({
  db: createAmplifyDb({ url }),
  email,
  seedExercises: loadSeedExercises(),
});

const server = new Server(
  { name: 'gymcito', version: '0.1.0' },
  {
    capabilities: { tools: {} },
    instructions:
      'Gymcito guarda el entrenamiento del usuario (series, peso, repeticiones, esfuerzo 1-10, medidas). ' +
      'Antes de escribir: usá get_summary o list_exercises para ubicar días de rutina y ejercicios, ' +
      'y corré la herramienta de escritura con dryRun: true para mostrarle al usuario qué se va a guardar. ' +
      'Las fechas son YYYY-MM-DD. Si un ejercicio no aparece, preguntá antes de usar allowNewExercise.',
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOL_DEFINITIONS }));
server.setRequestHandler(CallToolRequestSchema, async (request) =>
  runTool(handlers, request.params.name, request.params.arguments)
);

await server.connect(new StdioServerTransport());
console.error(`[gymcito-mcp] listo · backend ${url}${email ? '' : ' · falta GYMCITO_EMAIL'}`);
