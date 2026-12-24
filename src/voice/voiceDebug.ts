/**
 * Tiempos del arranque del coach en la consola, solo si `localStorage.gymcito_voice_debug = '1'`.
 * Ej.: [voz] mic 412 ms · token 0 ms (cache) · sdk 3 ms · connect 1630 ms · total 2045 ms
 */
export function voiceDebugEnabled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('gymcito_voice_debug') === '1';
  } catch {
    return false;
  }
}

export interface VoiceTimer {
  /** Marca el fin de una fase medida desde `since` (por defecto, el inicio del timer). */
  mark(phase: string, since?: number, extra?: string): void;
  /** Mide una promesa como una fase (las fases en paralelo se miden cada una desde el inicio). */
  time<T>(phase: string, promise: Promise<T>, extra?: () => string): Promise<T>;
  readonly t0: number;
  done(label?: string): void;
}

export function createVoiceTimer(label: string): VoiceTimer {
  const enabled = voiceDebugEnabled();
  const t0 = performance.now();
  const parts: string[] = [];
  const ms = (from: number) => Math.round(performance.now() - from);
  return {
    t0,
    mark(phase, since = t0, extra) {
      if (!enabled) return;
      parts.push(`${phase} ${ms(since)} ms${extra ? ` (${extra})` : ''}`);
    },
    time(phase, promise, extra) {
      if (!enabled) return promise;
      const start = performance.now();
      return promise.then(
        (value) => {
          parts.push(`${phase} ${ms(start)} ms${extra ? ` (${extra()})` : ''}`);
          return value;
        },
        (err) => {
          parts.push(`${phase} ${ms(start)} ms (error)`);
          throw err;
        }
      );
    },
    done(end = 'total') {
      if (!enabled) return;
      console.info(`[voz] ${label}: ${[...parts, `${end} ${ms(t0)} ms`].join(' · ')}`);
    },
  };
}

/** Log suelto (prefetch, precarga del SDK) con el mismo interruptor. */
export function voiceDebug(message: string): void {
  if (voiceDebugEnabled()) console.info(`[voz] ${message}`);
}
