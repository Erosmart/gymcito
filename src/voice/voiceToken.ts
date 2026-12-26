/**
 * Credencial para abrir la charla con el coach, pedida a GET /api/voice/token con el JWT del
 * usuario y guardada en memoria por poco tiempo, para que el toque vaya directo a conectar.
 *
 * - Voz: token de conversación WebRTC. Texto (?mode=text): URL firmada de WebSocket (la charla
 *   solo texto del SDK va por WebSocket; por WebRTC el agente cortaba a los pocos segundos).
 * - Cada credencial se usa una sola vez (ElevenLabs arma una sala por token): takeVoiceCredential
 *   la saca del cache.
 * - Vence según el `exp` del token (ElevenLabs los da por 15 minutos) o el `expiresInSec` del
 *   servidor, menos un margen de 60 s, con tope de 5 minutos; si no se puede leer, 60 s.
 * - Pedidos simultáneos del mismo tipo comparten la promesa.
 */
import { BACKEND_ENABLED, backend } from '../auth/backend';
import { voiceDebug } from './voiceDebug';

export type CredentialMode = 'voice' | 'text';
export type VoiceTokenError = 'signed_out' | 'rate_limited' | 'token_failed' | 'offline' | 'no_backend';

export type VoiceCredential = { kind: 'token'; token: string } | { kind: 'signedUrl'; signedUrl: string };
export type VoiceTokenResult =
  | { ok: true; credential: VoiceCredential; cached: boolean }
  | { ok: false; error: VoiceTokenError };

const DEFAULT_TTL_MS = 60_000;
const MAX_TTL_MS = 5 * 60_000;
const SAFETY_MARGIN_MS = 60_000;
/** Con mala señal el pedido puede quedar colgado: el servidor contesta (bien o mal) antes de esto. */
const FETCH_TIMEOUT_MS = 20_000;

const cache: Record<CredentialMode, { credential: VoiceCredential; expiresAt: number } | null> = {
  voice: null,
  text: null,
};
const inflight: Record<CredentialMode, Promise<VoiceTokenResult> | null> = { voice: null, text: null };

/** El JWT de la sesión. `failed`: no se pudo consultar (sin señal), que no es lo mismo que no tener cuenta. */
export async function readAccessToken(): Promise<{ jwt: string | null; failed: boolean }> {
  if (!BACKEND_ENABLED) return { jwt: null, failed: false };
  try {
    const { data, error } = await backend().auth.getSession();
    const jwt = data?.session?.access_token ?? null;
    return { jwt, failed: !jwt && Boolean(error) };
  } catch {
    return { jwt: null, failed: true };
  }
}

/** Hasta cuándo conviene usar la credencial. */
function expiryFor(credential: VoiceCredential, expiresInSec: unknown, now: number): number {
  let until = typeof expiresInSec === 'number' && expiresInSec > 0 ? now + expiresInSec * 1000 : 0;
  if (credential.kind === 'token') {
    try {
      const payload = credential.token.split('.')[1];
      const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
      if (typeof json.exp === 'number') until = json.exp * 1000;
    } catch {
      // no es un JWT legible
    }
  }
  if (!until) return now + DEFAULT_TTL_MS;
  return Math.min(now + MAX_TTL_MS, until - SAFETY_MARGIN_MS);
}

function freshEntry(mode: CredentialMode) {
  const entry = cache[mode];
  return entry && entry.expiresAt > Date.now() ? entry : null;
}

async function fetchCredential(mode: CredentialMode): Promise<
  { ok: true; credential: VoiceCredential; expiresInSec?: number } | { ok: false; error: VoiceTokenError }
> {
  if (!BACKEND_ENABLED) return { ok: false, error: 'no_backend' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, error: 'offline' };
  const { jwt, failed } = await readAccessToken();
  if (!jwt) {
    return { ok: false, error: !failed ? 'signed_out' : navigator.onLine === false ? 'offline' : 'token_failed' };
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(mode === 'text' ? '/api/voice/token?mode=text' : '/api/voice/token', {
      headers: { authorization: `Bearer ${jwt}` },
      cache: 'no-store',
      signal: abort.signal,
    });
    if (res.status === 401) return { ok: false, error: 'signed_out' };
    if (res.status === 429) return { ok: false, error: 'rate_limited' };
    if (!res.ok) return { ok: false, error: 'token_failed' };
    const body = (await res.json()) as { token?: string; signedUrl?: string; expiresInSec?: number };
    if (mode === 'text') {
      if (!body.signedUrl) return { ok: false, error: 'token_failed' };
      return { ok: true, credential: { kind: 'signedUrl', signedUrl: body.signedUrl }, expiresInSec: body.expiresInSec };
    }
    if (!body.token) return { ok: false, error: 'token_failed' };
    return { ok: true, credential: { kind: 'token', token: body.token }, expiresInSec: body.expiresInSec };
  } catch {
    return { ok: false, error: navigator.onLine === false ? 'offline' : 'token_failed' };
  } finally {
    clearTimeout(timer);
  }
}

/** Pide una credencial si no hay una vigente (o ya en camino). No falla: el error vuelve en el resultado. */
export function prefetchVoiceCredential(mode: CredentialMode = 'voice', reason = 'prefetch'): Promise<VoiceTokenResult> {
  const entry = freshEntry(mode);
  if (entry) return Promise.resolve({ ok: true, credential: entry.credential, cached: true });
  let pending = inflight[mode];
  if (!pending) {
    const t0 = performance.now();
    pending = fetchCredential(mode)
      .then((result): VoiceTokenResult => {
        voiceDebug(
          `credencial ${mode} (${reason}) ${result.ok ? 'ok' : result.error} en ${Math.round(performance.now() - t0)} ms`
        );
        if (!result.ok) return result;
        cache[mode] = {
          credential: result.credential,
          expiresAt: expiryFor(result.credential, result.expiresInSec, Date.now()),
        };
        return { ok: true, credential: result.credential, cached: false };
      })
      .finally(() => {
        inflight[mode] = null;
      });
    inflight[mode] = pending;
  }
  return pending;
}

/** Credencial para conectar ya: la del cache (y la saca) o una nueva. */
export async function takeVoiceCredential(mode: CredentialMode): Promise<VoiceTokenResult> {
  const entry = freshEntry(mode);
  if (entry) {
    cache[mode] = null;
    return { ok: true, credential: entry.credential, cached: true };
  }
  const result = await prefetchVoiceCredential(mode, 'toque');
  if (result.ok) cache[mode] = null;
  return result.ok ? { ...result, cached: false } : result;
}

/** Hay una credencial vigente en memoria (para no pedir otra en cada pointerdown). */
export function hasFreshVoiceCredential(mode: CredentialMode = 'voice'): boolean {
  return Boolean(freshEntry(mode));
}

/** Al cerrar sesión o si el servidor rechazó el JWT. */
export function clearVoiceCredentials(): void {
  cache.voice = null;
  cache.text = null;
}
