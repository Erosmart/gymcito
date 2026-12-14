import { createClient } from '@aws-amplifygen3/backend-client-js';

const BACKEND_URL = import.meta.env.AMPLIFY_BACKEND_URL;
const PUBLISHABLE_KEY = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;

/** false en `npm run dev` sin backend: la app sigue andando solo con localStorage. */
export const BACKEND_ENABLED = Boolean(BACKEND_URL && PUBLISHABLE_KEY);

type Backend = ReturnType<typeof createClient>;
let client: Backend | undefined;

/** Un solo cliente para toda la página: maneja el login y las consultas a la base. */
export function backend(): Backend {
  if (!BACKEND_ENABLED) throw new Error('Backend no configurado');
  if (!client) client = createClient(BACKEND_URL, PUBLISHABLE_KEY);
  return client;
}

/** Traduce los códigos de error del login a una frase para el usuario. */
export function authErrorMessage(
  error: { code?: string; status?: number; message?: string } | null | undefined,
  language: 'es' | 'en'
): string {
  const es = language === 'es';
  if (!error) return '';
  if (error.status === 0) {
    return es
      ? 'No hay conexión con el servidor. Revisá tu internet y probá de nuevo.'
      : "Can't reach the server. Check your connection and try again.";
  }
  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return es ? 'El correo o la contraseña no coinciden.' : 'Wrong email or password.';
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
    case 'USER_ALREADY_EXISTS':
      return es
        ? 'Ya hay una cuenta con ese correo. Probá iniciar sesión.'
        : 'An account with that email already exists. Try signing in.';
    case 'PASSWORD_TOO_SHORT':
      return es
        ? 'La contraseña tiene que tener al menos 8 caracteres.'
        : 'Password must be at least 8 characters.';
    case 'INVALID_EMAIL':
      return es ? 'Ese correo no parece válido.' : "That email doesn't look valid.";
    case 'EMAIL_NOT_VERIFIED':
      return es
        ? 'Confirmá tu correo con el enlace que te mandamos y volvé a entrar.'
        : 'Confirm your email with the link we sent, then sign in.';
    default:
      return es
        ? 'Algo salió mal. Probá de nuevo en un momento.'
        : 'Something went wrong. Please try again.';
  }
}
