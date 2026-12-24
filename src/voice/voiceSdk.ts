/**
 * El SDK de ElevenLabs (LiveKit/WebRTC, ~700 kB) va en su propio chunk: el botón se pinta sin
 * esperarlo y el SDK se precarga en un momento libre después de mostrar Hoy, así el primer toque
 * no lo descarga.
 */
import { voiceDebug } from './voiceDebug';

type VoiceSdk = typeof import('@elevenlabs/client');

let sdkPromise: Promise<VoiceSdk> | null = null;

export function loadVoiceSdk(): Promise<VoiceSdk> {
  if (!sdkPromise) {
    const t0 = performance.now();
    sdkPromise = import('@elevenlabs/client').then(
      (mod) => {
        voiceDebug(`sdk cargado en ${Math.round(performance.now() - t0)} ms`);
        return mod;
      },
      (err) => {
        sdkPromise = null; // reintentar en el próximo toque (p. ej. sin conexión)
        throw err;
      }
    );
  }
  return sdkPromise;
}

/** Precarga el SDK cuando el navegador está libre (o a los 2 s, lo que pase primero). */
export function preloadVoiceSdkWhenIdle(): () => void {
  if (sdkPromise) return () => undefined;
  const run = () => void loadVoiceSdk().catch(() => undefined);
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout: 2000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 800);
  return () => window.clearTimeout(id);
}
