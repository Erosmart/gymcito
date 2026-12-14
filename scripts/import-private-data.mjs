// Sube los datos personales de private/data/ a la cuenta de UN usuario de Gymcito.
//
// Uso (PowerShell), después de crear la cuenta en la app con ese correo:
//   $env:AMPLIFY_BACKEND_URL = "<URL del backend del entorno>"   # ver docs/03-BACKEND-AMPLIFY.md
//   $env:AWS_REGION = "us-east-1"
//   node scripts/import-private-data.mjs --email tu@correo.com
//
// Corre en tu máquina con tus credenciales de AWS (`aws login`): firma como `service_role`,
// busca al usuario por correo y escribe su fila en `user_state`. Los datos no pasan por el repo
// ni por el navegador de nadie más; la seguridad por fila hace que solo ese usuario los vea.
// Si la cuenta ya tenía datos en la nube, pide --force para reemplazarlos.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { createServerAdmin } from '@aws-amplifygen3/auth-js/server';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const email = arg('email')?.trim().toLowerCase();
const force = args.includes('--force');
const url = process.env.AMPLIFY_BACKEND_URL;

function fail(msg) {
  console.error(`Error: ${msg}`);
  process.exit(1);
}
if (!email) fail('falta --email <correo de la cuenta>.');
if (!url) fail('falta la variable AMPLIFY_BACKEND_URL.');
if (!process.env.AWS_REGION && !process.env.AWS_DEFAULT_REGION) process.env.AWS_REGION = 'us-east-1';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
if (!existsSync(new URL('../private/data/profile.json', import.meta.url))) {
  fail('no existe private/data/: no hay datos personales para subir.');
}

const reference = read('private/data/reference.json');
const state = {
  version: 2,
  profile: { ...read('private/data/profile.json'), onboardingDone: true },
  reference: { ...reference, isDemo: false },
  exercises: read('src/data/json/exercises.json'),
  routines: read('src/data/json/routines.json'),
  activeRoutineId: 'rutina-propuesta',
  sessions: read('private/data/sessions.json'),
  activeSessionId: null,
  measurements: read('private/data/measurements.json'),
  proteinLogs: read('private/data/proteinLogs.json'),
};

const admin = createServerAdmin({ baseUrl: `${url}/auth` });
const found = await admin.listUsers({ search: { field: 'email', value: email } });
if (found.error) fail(`no se pudo buscar el usuario: ${found.error.message}`);
const user = found.data?.users?.find((u) => u.email?.toLowerCase() === email);
if (!user) fail(`no hay ninguna cuenta con ${email}. Creala primero desde la app ("Crear cuenta").`);

const db = createClient(url, { awsCredentialsProvider: fromNodeProviderChain() });
const existing = await db.from('user_state').select('revision, updated_at').eq('owner_id', user.id).maybeSingle();
if (existing.error) fail(`no se pudo leer user_state: ${existing.error.message}`);
if (existing.data && !force) {
  fail(
    `la cuenta ya tiene datos en la nube (actualizados ${existing.data.updated_at}). ` +
      'Volvé a correr con --force para reemplazarlos por los de private/data/.'
  );
}

const { error } = await db.from('user_state').upsert(
  {
    owner_id: user.id,
    state,
    revision: (existing.data?.revision ?? 0) + 1,
    updated_at: new Date().toISOString(),
  },
  { onConflict: 'owner_id' }
);
if (error) fail(`no se pudo guardar: ${error.message}`);

console.log(
  `Listo: ${state.sessions.length} sesiones, ${state.measurements.length} mediciones, ` +
    `${state.proteinLogs.length} registros de proteína y el informe de antropometría ` +
    `quedaron en la cuenta ${email}. Cerrá sesión y volvé a entrar en la app para verlos.`
);
