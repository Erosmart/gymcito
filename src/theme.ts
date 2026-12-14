/**
 * Tema visual: claro "crystal leaf" (por defecto) u oscuro (`html.dark`).
 * La preferencia se guarda en localStorage (`gymcito_theme`): 'light' | 'dark' | 'system'.
 * index.html aplica la misma lógica antes del primer pintado; este módulo la repite al cambiar.
 */
export type ThemePreference = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'gymcito_theme';
export const THEME_PREFERENCES: ThemePreference[] = ['light', 'dark', 'system'];

const THEME_COLORS = { light: '#f4fbf0', dark: '#09090b' } as const;
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function getThemePreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // localStorage bloqueado: seguimos con el sistema
  }
  return 'system';
}

function resolve(pref: ThemePreference): 'light' | 'dark' {
  if (pref !== 'system') return pref;
  return window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light';
}

export function applyTheme(pref: ThemePreference = getThemePreference()): void {
  const mode = resolve(pref);
  document.documentElement.classList.toggle('dark', mode === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[mode]);
}

export function setThemePreference(pref: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // sin persistencia: igual se aplica en esta sesión
  }
  applyTheme(pref);
}

/** Si la preferencia es 'system', sigue los cambios del sistema operativo en vivo. */
export function watchSystemTheme(): void {
  window.matchMedia?.(DARK_QUERY).addEventListener?.('change', () => {
    if (getThemePreference() === 'system') applyTheme('system');
  });
}
