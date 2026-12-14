/**
 * Servidor mínimo de Gymcito para /api (Amplify lo corre con @aws-amplifygen3/adapter-nodejs;
 * el resto de las rutas las sirve Amplify desde dist/).
 *
 *   GET /api/voice/token  → { token, expiresInSec }
 *     Requiere `Authorization: Bearer <JWT del backend de Amplify>` (el access_token de
 *     backend().auth.getSession()). El JWT se verifica haciendo una consulta al backend COMO ese
 *     usuario: si el backend lo rechaza, respondemos 401. Después le pedimos a ElevenLabs un token
 *     de conversación (WebRTC) para el agente privado. La clave de ElevenLabs nunca sale de acá.
 *   GET /api/health       → { ok: true }
 *
 * Variables (en Amplify, por `aws amplifygen3 var set`; el backend pone las AMPLIFY_* solo):
 *   ELEVENLABS_API_KEY            secreta, se lee en tiempo de ejecución
 *   AMPLIFY_BACKEND_URL           la pone Amplify
 *   AMPLIFY_BACKEND_PUBLISHABLE_KEY la pone Amplify
 *   ELEVENLABS_AGENT_ID           opcional; por defecto el de server/voice-agent.mjs
 *
 * En local: `npm run dev:api` (lee .env.local; ver README, sección "Coach de voz").
 */
import { createServer } from 'node:http';
import { VOICE_AGENT_ID } from './voice-agent.mjs';

const HOST = process.env.HOST ?? '127.0.0.1';
const PORT = Number(process.env.PORT ?? 8787);

// En local se acepta el nombre que usa .env.local; en Amplify es ELEVENLABS_API_KEY.
const ELEVENLABS_API_KEY = (process.env.ELEVENLABS_API_KEY ?? process.env.ELEVELAB_API_2 ?? '').trim();
const AGENT_ID = process.env.ELEVENLABS_AGENT_ID ?? VOICE_AGENT_ID;
const BACKEND_URL = (process.env.AMPLIFY_BACKEND_URL ?? '').replace(/\/+$/, '');
const PUBLISHABLE_KEY = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '';

// Límite simple por usuario para no gastar créditos de ElevenLabs: 20 tokens cada 10 minutos.
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 20;
const rate = new Map();

function json(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

/** Lee el `sub` y el `exp` del JWT sin verificar la firma (eso lo hace el backend). */
function readClaims(jwt) {
  try {
    const [, payload] = jwt.split('.');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof claims === 'object' && claims ? claims : null;
  } catch {
    return null;
  }
}

/**
 * Verifica el JWT pidiéndole al backend de Amplify una consulta como ese usuario. Un token
 * vencido, falso o firmado por otro backend vuelve 401. user_state tiene RLS por dueño, así que
 * la consulta no expone datos de nadie (y no los usamos).
 */
async function verifyUser(jwt) {
  const claims = readClaims(jwt);
  if (!claims || typeof claims.sub !== 'string' || !claims.sub) return null;
  if (typeof claims.exp === 'number' && claims.exp * 1000 < Date.now()) return null;

  const res = await fetch(`${BACKEND_URL}/rest/user_state?select=owner_id&limit=1`, {
    headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${jwt}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const rows = await res.json().catch(() => null);
  if (!Array.isArray(rows)) return null;
  if (rows.length > 0 && rows[0].owner_id !== claims.sub) return null;
  return { id: claims.sub };
}

function allow(userId) {
  const now = Date.now();
  const recent = (rate.get(userId) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    rate.set(userId, recent);
    return false;
  }
  recent.push(now);
  rate.set(userId, recent);
  if (rate.size > 5000) rate.clear();
  return true;
}

async function handleVoiceToken(req, res) {
  if (!BACKEND_URL || !PUBLISHABLE_KEY) {
    return json(res, 503, { error: 'backend_not_configured' });
  }
  if (!ELEVENLABS_API_KEY) {
    return json(res, 503, { error: 'voice_not_configured' });
  }

  const auth = req.headers.authorization ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(auth);
  if (!match) {
    return json(res, 401, { error: 'unauthorized' }, { 'www-authenticate': 'Bearer' });
  }

  let user;
  try {
    user = await verifyUser(match[1]);
  } catch {
    return json(res, 502, { error: 'auth_check_failed' });
  }
  if (!user) {
    return json(res, 401, { error: 'unauthorized' }, { 'www-authenticate': 'Bearer' });
  }
  if (!allow(user.id)) {
    return json(res, 429, { error: 'too_many_requests' }, { 'retry-after': '120' });
  }

  try {
    const url = `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(AGENT_ID)}`;
    const el = await fetch(url, {
      headers: { 'xi-api-key': ELEVENLABS_API_KEY },
      signal: AbortSignal.timeout(10000),
    });
    if (!el.ok) {
      console.error(`elevenlabs token error: ${el.status}`);
      return json(res, 502, { error: 'voice_provider_error' });
    }
    const body = await el.json();
    if (typeof body.token !== 'string') return json(res, 502, { error: 'voice_provider_error' });
    return json(res, 200, { token: body.token, expiresInSec: 600 });
  } catch {
    return json(res, 502, { error: 'voice_provider_unreachable' });
  }
}

const server = createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');

  if (pathname === '/api/health') return json(res, 200, { ok: true });

  if (pathname === '/api/voice/token') {
    if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' }, { allow: 'GET' });
    handleVoiceToken(req, res).catch(() => {
      if (!res.headersSent) json(res, 500, { error: 'internal' });
    });
    return;
  }

  json(res, 404, { error: 'not_found' });
});

server.listen(PORT, HOST, () => {
  console.log(`gymcito api en http://${HOST}:${PORT}`);
});
