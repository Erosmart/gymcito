// Acceso real a la base de Gymcito (tabla public.user_state del backend de Amplify Gen 3).
//
// Misma autenticación que scripts/import-private-data.mjs: busca al usuario por correo con
// createServerAdmin y lee/escribe su fila firmando como `service_role` con las credenciales
// de AWS de tu máquina (perfil del AWS CLI / `aws login`). Nada de esto pasa por el navegador.
//
// Interfaz (la misma que implementa el doble en memoria de los tests):
//   resolveOwnerId(email)                    → id del usuario (o error si no existe)
//   readRow(ownerId)                         → { state, revision, updatedAt } | null
//   updateRow(ownerId, state, knownRevision) → true si escribió; false si la revisión cambió
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { createServerAdmin } from '@aws-amplifygen3/auth-js/server';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';

export function createAmplifyDb({ url }) {
  const admin = createServerAdmin({ baseUrl: `${url}/auth` });
  const db = createClient(url, { awsCredentialsProvider: fromNodeProviderChain() });

  return {
    async resolveOwnerId(email) {
      const target = email.trim().toLowerCase();
      const found = await admin.listUsers({ search: { field: 'email', value: target } });
      if (found.error) throw new Error(`no se pudo buscar el usuario: ${found.error.message}`);
      const user = found.data?.users?.find((u) => u.email?.toLowerCase() === target);
      if (!user) {
        throw new Error(`no hay ninguna cuenta de Gymcito con ese correo en ${url}.`);
      }
      return user.id;
    },

    async readRow(ownerId) {
      const { data, error } = await db
        .from('user_state')
        .select('state, revision, updated_at')
        .eq('owner_id', ownerId)
        .maybeSingle();
      if (error) throw new Error(`no se pudo leer user_state: ${error.message}`);
      if (!data) return null;
      return { state: data.state, revision: Number(data.revision), updatedAt: data.updated_at };
    },

    // Igual que pushCloudState de la app: solo escribe si la nube sigue en la revisión leída.
    async updateRow(ownerId, state, knownRevision) {
      const { data, error } = await db
        .from('user_state')
        .update({ state, revision: knownRevision + 1, updated_at: new Date().toISOString() })
        .eq('owner_id', ownerId)
        .eq('revision', knownRevision)
        .select('revision');
      if (error) throw new Error(`no se pudo guardar user_state: ${error.message}`);
      return Array.isArray(data) && data.length > 0;
    },
  };
}
