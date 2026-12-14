import { useCallback, useEffect, useState } from 'react';
import { BACKEND_ENABLED, backend } from './backend';

export interface AuthUser {
  id: string;
  email: string | null;
  name: string | null;
}

export type AuthStatus = 'checking' | 'signedOut' | 'signedIn' | 'disabled';

/**
 * Estado del login. Al cargar la página pregunta la sesión una sola vez (también recoge el
 * regreso de un login con Google). Sin backend configurado devuelve `disabled`.
 */
export function useAuth() {
  const [status, setStatus] = useState<AuthStatus>(BACKEND_ENABLED ? 'checking' : 'disabled');
  const [user, setUser] = useState<AuthUser | null>(null);

  const refresh = useCallback(async () => {
    if (!BACKEND_ENABLED) return null;
    try {
      const { data } = await backend().auth.getSession();
      const u = data.session?.user;
      if (u) {
        const next: AuthUser = { id: u.id, email: u.email ?? null, name: u.name ?? null };
        setUser(next);
        setStatus('signedIn');
        return next;
      }
    } catch {
      // Sin red: se trata como sesión cerrada; la app sigue en modo local.
    }
    setUser(null);
    setStatus('signedOut');
    return null;
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signOut = useCallback(async () => {
    if (BACKEND_ENABLED) await backend().auth.signOut();
    setUser(null);
    setStatus('signedOut');
  }, []);

  return { status, user, refresh, signOut };
}
