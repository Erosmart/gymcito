import { useCallback, useEffect, useState } from 'react';
import { BACKEND_ENABLED, backend } from './backend';

export interface AuthUser {
  id: string;
  email: string | null;
  name: string | null;
}

export type AuthStatus = 'checking' | 'signedOut' | 'signedIn' | 'disabled';

/** Última cuenta con sesión en este navegador: permite abrir la app sin señal y sin esperar. */
const USER_KEY = 'gymcito_user_v1';

function readUser(): AuthUser | null {
  try {
    const u = JSON.parse(localStorage.getItem(USER_KEY) ?? 'null') as AuthUser | null;
    return u && typeof u.id === 'string' ? u : null;
  } catch {
    return null;
  }
}

function rememberUser(user: AuthUser | null) {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

/**
 * Estado del login. Si este navegador ya tenía una sesión, arranca con ella y la confirma en
 * segundo plano: solo se cierra si el servidor contesta que terminó. Sin red no se cierra nada
 * (en el gimnasio es lo normal). Sin backend configurado devuelve `disabled`.
 */
export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(() => (BACKEND_ENABLED ? readUser() : null));
  const [status, setStatus] = useState<AuthStatus>(() =>
    !BACKEND_ENABLED ? 'disabled' : user ? 'signedIn' : 'checking'
  );

  const refresh = useCallback(async () => {
    if (!BACKEND_ENABLED) return null;
    let failed = false;
    try {
      const { data, error } = await backend().auth.getSession();
      const u = data?.session?.user;
      if (u) {
        const next: AuthUser = { id: u.id, email: u.email ?? null, name: u.name ?? null };
        rememberUser(next);
        setUser((prev) =>
          prev && prev.id === next.id && prev.email === next.email && prev.name === next.name
            ? prev
            : next
        );
        setStatus('signedIn');
        return next;
      }
      failed = Boolean(error);
    } catch {
      failed = true;
    }
    const known = readUser();
    if (failed && known) {
      setUser((prev) => prev ?? known);
      setStatus('signedIn');
      return known;
    }
    rememberUser(null);
    setUser(null);
    setStatus('signedOut');
    return null;
  }, []);

  useEffect(() => {
    void refresh();
    const onOnline = () => void refresh();
    // La sesión se cerró o cambió en otra pestaña: esta la sigue.
    const onStorage = (event: StorageEvent) => {
      if (!BACKEND_ENABLED || event.key !== USER_KEY) return;
      if (event.newValue) {
        void refresh();
      } else {
        setUser(null);
        setStatus('signedOut');
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh]);

  /** Devuelve false si no se pudo cerrar (por ejemplo, sin conexión). */
  const signOut = useCallback(async (): Promise<boolean> => {
    if (BACKEND_ENABLED) {
      try {
        const { error } = await backend().auth.signOut();
        if (error) return false;
      } catch {
        return false;
      }
    }
    rememberUser(null);
    setUser(null);
    setStatus('signedOut');
    return true;
  }, []);

  return { status, user, refresh, signOut };
}
