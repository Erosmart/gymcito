// Suma a la cuenta de UN usuario las sesiones y ejercicios nuevos, sin pisar lo que ya tiene.
//
// A diferencia de import-private-data.mjs (que reemplaza todo con --force), este script lee el
// estado que la cuenta tiene hoy en la nube y solo AGREGA lo que falta, comparando por id:
//   - sesiones de private/data/sessions.json
//   - ejercicios de src/data/json/exercises.json
//   - mediciones corporales de private/data/measurements.json
//   - registros de proteína de private/data/proteinLogs.json (por fecha)
//   - el informe de antropometría y el plan de alimentación de private/data/reference.json,
//     solo si la cuenta no lo tiene o tiene el de demostración
// Los archivos locales tienen el historial completo desde el 5/12/2026, así que una cuenta a la
// que le falte cualquier sesión vieja también la recibe.
// Nada de lo cargado desde la app se borra ni se modifica.
//
// Uso (PowerShell), con `aws login` hecho:
//   $env:AMPLIFY_BACKEND_URL = "<URL del backend del entorno>"   # ver docs/03-BACKEND-AMPLIFY.md
//   node scripts/push-sessions.mjs --email tu@correo.com            # muestra qué agregaría
//   node scripts/push-sessions.mjs --email tu@correo.com --apply    # lo guarda
//   Agregar --profile para actualizar también talla y peso del perfil con los de
//   private/data/profile.json (pisa esos dos campos en la nube).
import { readFileSync } from 'node:fs';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { createServerAdmin } from '@aws-amplifygen3/auth-js/server';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const email = arg('email')?.trim().toLowerCase();
const apply = args.includes('--apply');
const withProfile = args.includes('--profile');
const url = process.env.AMPLIFY_BACKEND_URL;

function fail(msg) {
  console.error(`Error: ${msg}`);
  process.exit(1);
}
if (!email) fail('falta --email <correo de la cuenta>.');
if (!url) fail('falta la variable AMPLIFY_BACKEND_URL.');
if (!process.env.AWS_REGION && !process.env.AWS_DEFAULT_REGION) process.env.AWS_REGION = 'us-east-1';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const localSessions = read('private/data/sessions.json');
const localExercises = read('src/data/json/exercises.json');
const localProtein = read('private/data/proteinLogs.json');
const localMeasurements = read('private/data/measurements.json');
const localReference = read('private/data/reference.json');
const localProfile = read('private/data/profile.json');

const admin = createServerAdmin({ baseUrl: `${url}/auth` });
const found = await admin.listUsers({ search: { field: 'email', value: email } });
if (found.error) fail(`no se pudo buscar el usuario: ${found.error.message}`);
const user = found.data?.users?.find((u) => u.email?.toLowerCase() === email);
if (!user) fail(`no hay ninguna cuenta con ${email}. Creala primero desde la app ("Crear cuenta").`);

const db = createClient(url, { awsCredentialsProvider: fromNodeProviderChain() });
const current = await db.from('user_state').select('state, revision').eq('owner_id', user.id).maybeSingle();
if (current.error) fail(`no se pudo leer user_state: ${current.error.message}`);
if (!current.data) {
  fail('la cuenta todavía no tiene datos en la nube. Usá scripts/import-private-data.mjs para la primera carga.');
}

const state = current.data.state;
const missingById = (have, incoming) => {
  const ids = new Set((have ?? []).map((item) => item.id));
  return incoming.filter((item) => !ids.has(item.id));
};
const newSessions = missingById(state.sessions, localSessions);
const newExercises = missingById(state.exercises, localExercises);
const newMeasurements = missingById(state.measurements, localMeasurements);
const proteinDates = new Set((state.proteinLogs ?? []).map((p) => p.date));
const newProtein = localProtein.filter((p) => !proteinDates.has(p.date));

const addReference = !state.reference || state.reference.isDemo !== false;
const profilePatch = {};
if (withProfile) {
  for (const key of ['heightCm', 'heightToConfirm', 'weightKg']) {
    if (localProfile[key] !== undefined && state.profile?.[key] !== localProfile[key]) {
      profilePatch[key] = localProfile[key];
    }
  }
}
const profileChanges = Object.keys(profilePatch).length;

console.log(`Cuenta ${email}: ${state.sessions?.length ?? 0} sesiones en la nube.`);
console.log(`Para agregar: ${newSessions.length} sesiones, ${newExercises.length} ejercicios, ${newMeasurements.length} mediciones, ${newProtein.length} registros de proteína.`);
for (const s of newSessions) {
  const sets = s.blocks.reduce((total, b) => total + b.sets.length, 0);
  console.log(`  + ${s.date}  ${s.routineDayName}  (${sets} series)`);
}
for (const e of newExercises) console.log(`  + ejercicio: ${e.name}`);
for (const m of newMeasurements) console.log(`  + medición: ${m.date}  ${m.weightKg ?? '?'} kg`);
if (addReference) console.log('  + informe de antropometría 2023 y plan de alimentación');
if (profileChanges) console.log(`  ~ perfil: ${JSON.stringify(profilePatch)}`);

if (newSessions.length + newExercises.length + newMeasurements.length + newProtein.length === 0 && !addReference && !profileChanges) {
  console.log('No hay nada nuevo para agregar.');
  process.exit(0);
}
if (!apply) {
  console.log('\nNo se guardó nada. Volvé a correr con --apply para guardarlo.');
  process.exit(0);
}

const next = {
  ...state,
  ...(profileChanges ? { profile: { ...state.profile, ...profilePatch } } : {}),
  ...(addReference ? { reference: { ...localReference, isDemo: false } } : {}),
  exercises: [...(state.exercises ?? []), ...newExercises],
  sessions: [...(state.sessions ?? []), ...newSessions].sort((a, b) => b.startTime.localeCompare(a.startTime)),
  measurements: [...(state.measurements ?? []), ...newMeasurements].sort((a, b) => b.date.localeCompare(a.date)),
  proteinLogs: [...(state.proteinLogs ?? []), ...newProtein],
};

// Solo escribe si nadie cambió la fila mientras tanto (misma revisión que se leyó).
const saved = await db
  .from('user_state')
  .update({ state: next, revision: current.data.revision + 1, updated_at: new Date().toISOString() })
  .eq('owner_id', user.id)
  .eq('revision', current.data.revision)
  .select('revision');
if (saved.error) fail(`no se pudo guardar: ${saved.error.message}`);
if (!saved.data?.length) {
  fail('la cuenta cambió mientras se guardaba (¿la app abierta sincronizando?). Volvé a correr el script.');
}

console.log(`\nListo: guardado en la cuenta ${email}. Recargá la app para verlo.`);
