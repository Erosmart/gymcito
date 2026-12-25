import { Component, type ErrorInfo, type ReactNode } from 'react';

const RELOAD_KEY = 'gymcito_reloaded_at';

/**
 * Después de publicar una versión nueva, una pestaña vieja puede pedir un archivo que ya no
 * existe. Recargar trae la versión nueva; se hace una sola vez por minuto para no entrar en bucle
 * y solo si el servidor responde (con mala señal, recargar dejaría la página en blanco).
 */
async function reloadForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < 60_000) return;
    const response = await fetch('/index.html', { cache: 'no-store' });
    if (!response.ok) return;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    window.location.reload();
  } catch {
    // Sin conexión: queda el aviso con el botón para volver a cargar.
  }
}

const isChunkError = (e: unknown) =>
  /dynamically imported module|Importing a module script failed|Unable to preload CSS|error loading/i.test(
    String((e as Error)?.message ?? e)
  );

/** Un error en una pantalla no deja la app en blanco: se avisa y se puede seguir. */
export class ErrorBoundary extends Component<
  { children: ReactNode; /** Sin aviso: la parte que falló no se muestra. */ silent?: boolean },
  { error: unknown }
> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('[gymcito]', error, info.componentStack);
    if (isChunkError(error) && !this.props.silent) void reloadForNewVersion();
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.silent) return null;
    const es = document.documentElement.lang !== 'en';
    const offline = isChunkError(this.state.error);
    return (
      <div className="glass-card stack-sm" role="alert" style={{ margin: 14 }}>
        <div className="font-bold">
          {offline
            ? es
              ? 'Esta parte necesita conexión la primera vez'
              : 'This part needs a connection the first time'
            : es
              ? 'Algo falló en esta pantalla'
              : 'Something went wrong on this screen'}
        </div>
        <p className="text-sm text-secondary" style={{ margin: 0 }}>
          {es
            ? 'Lo que cargaste está guardado en este dispositivo.'
            : 'Everything you logged is saved on this device.'}
        </p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          {es ? 'Volver a cargar' : 'Reload'}
        </button>
      </div>
    );
  }
}
