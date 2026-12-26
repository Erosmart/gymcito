/**
 * Servidor mínimo de Gymcito para /api (Amplify lo corre con @aws-amplifygen3/adapter-nodejs;
 * el resto de las rutas las sirve Amplify desde dist/).
 *
 *   GET /api/voice/token  → { token, expiresInSec }   (?mode=text → { signedUrl, expiresInSec })
 *     Requiere `Authorization: Bearer <JWT del backend de Amplify>` (el access_token de
 *     backend().auth.getSession()). El JWT se verifica haciendo una consulta al backend COMO ese
 *     usuario: si el backend lo rechaza, respondemos 401. Después le pedimos a ElevenLabs un token
 *     de conversación (WebRTC) para el agente privado, o una URL firmada (WebSocket) para la charla solo
 *     texto. Los JWT verificados se recuerdan 3 minutos (por hash). La clave nunca sale de acá.
 *   GET  /api/studies/status → { available }  true solo si hay ANTHROPIC_API_KEY (y backend).
 *   POST /api/studies/parse  → { result }  Lee un estudio antropométrico o médico (PDF o foto) con
 *     Claude y devuelve los valores en JSON. Requiere el mismo JWT que /api/voice/token. Cuerpo:
 *     { mediaType, data (base64), fileName? }, hasta 8 MB de archivo. El archivo no se guarda.
 *   GET /api/health       → { ok: true }
 *
 * Variables (en Amplify, por `aws amplifygen3 var set`; el backend pone las AMPLIFY_* solo):
 *   ELEVENLABS_API_KEY            secreta, se lee en tiempo de ejecución
 *   AMPLIFY_BACKEND_URL           la pone Amplify
 *   AMPLIFY_BACKEND_PUBLISHABLE_KEY la pone Amplify
 *   ELEVENLABS_AGENT_ID           opcional; por defecto el de server/voice-agent.mjs
 *   ANTHROPIC_API_KEY             secreta, para leer estudios con Claude (nunca con prefijo VITE_)
 *
 * En local: `npm run dev:api` (lee .env.local; ver README, sección "Coach de voz").
 */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { VOICE_AGENT_ID } from './voice-agent.mjs';
import { parseStudy, STUDY_MEDIA_TYPES, STUDY_MAX_BYTES } from './studies.mjs';

const HOST = process.env.HOST ?? '127.0.0.1';
const PORT = Number(process.env.PORT ?? 8787);

// En local se acepta el nombre que usa .env.local; en Amplify es ELEVENLABS_API_KEY.
const ELEVENLABS_API_KEY = (process.env.ELEVENLABS_API_KEY ?? process.env.ELEVELAB_API_2 ?? '').trim();
const AGENT_ID = process.env.ELEVENLABS_AGENT_ID ?? VOICE_AGENT_ID;
const BACKEND_URL = (process.env.AMPLIFY_BACKEND_URL ?? '').replace(/\/+$/, '');
const PUBLISHABLE_KEY = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '';
const ANTHROPIC_API_KEY = (process.env.ANTHROPIC_API_KEY ?? '').trim();

// Límite simple por usuario para no gastar créditos de ElevenLabs: 30 tokens cada 10 minutos
// (la app pide uno por adelantado al mostrar el botón, así que cada charla puede gastar dos).
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 30;

// JWT ya verificados contra el backend (clave: sha256 del token, nunca el token). Evita repetir la
// consulta al backend en cada pedido del mismo usuario. Vence a los 3 minutos o cuando vence el JWT,
// lo que pase primero; un JWT nuevo (otra sesión, token renovado) se verifica de cero.
const VERIFIED_TTL_MS = 3 * 60 * 1000;
const VERIFIED_MAX = 2000;
const verified = new Map();

const jwtKey = (jwt) => createHash('sha256').update(jwt).digest('base64url');

function cachedUser(jwt) {
  const key = jwtKey(jwt);
  const hit = verified.get(key);
  if (!hit) return null;
  if (hit.until <= Date.now()) {
    verified.delete(key);
    return null;
  }
  return hit.user;
}

function rememberUser(jwt, user, expSec) {
  if (verified.size >= VERIFIED_MAX) {
    const now = Date.now();
    for (const [k, v] of verified) if (v.until <= now) verified.delete(k);
    if (verified.size >= VERIFIED_MAX) verified.clear();
  }
  const byExp = typeof expSec === 'number' ? expSec * 1000 : Infinity;
  verified.set(jwtKey(jwt), { user, until: Math.min(Date.now() + VERIFIED_TTL_MS, byExp) });
}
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
 * la consulta no expone datos de nadie (y no los usamos). Si el backend falla (no contesta si el
 * token vale) tira error: es un 502, no un "iniciá sesión".
 */
async function verifyUser(jwt) {
  const claims = readClaims(jwt);
  if (!claims || typeof claims.sub !== 'string' || !claims.sub) return null;
  if (typeof claims.exp === 'number' && claims.exp * 1000 < Date.now()) return null;

  const cached = cachedUser(jwt);
  if (cached) return cached;

  const res = await fetch(`${BACKEND_URL}/rest/user_state?select=owner_id&limit=1`, {
    headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${jwt}` },
    signal: AbortSignal.timeout(8000),
  });
  if (res.status >= 500 || res.status === 429) throw new Error(`backend ${res.status}`);
  if (!res.ok) return null;
  const rows = await res.json();
  if (!Array.isArray(rows)) return null;
  if (rows.length > 0 && rows[0].owner_id !== claims.sub) return null;
  const user = { id: claims.sub };
  rememberUser(jwt, user, claims.exp);
  return user;
}

function allow(userId, bucket = 'voice', max = RATE_MAX, windowMs = RATE_WINDOW_MS) {
  const key = `${bucket}:${userId}`;
  const now = Date.now();
  const recent = (rate.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    rate.set(key, recent);
    return false;
  }
  recent.push(now);
  rate.set(key, recent);
  if (rate.size > 5000) rate.clear();
  return true;
}

/**
 * Exige `Authorization: Bearer <JWT>` y lo verifica con verifyUser. Si falla, ya respondió
 * (401 o 502) y devuelve null.
 */
async function requireUser(req, res) {
  const auth = req.headers.authorization ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(auth);
  if (!match) {
    json(res, 401, { error: 'unauthorized' }, { 'www-authenticate': 'Bearer' });
    return null;
  }
  let user;
  try {
    user = await verifyUser(match[1]);
  } catch {
    json(res, 502, { error: 'auth_check_failed' });
    return null;
  }
  if (!user) {
    json(res, 401, { error: 'unauthorized' }, { 'www-authenticate': 'Bearer' });
    return null;
  }
  return user;
}

/**
 * Lee el cuerpo JSON con un tope de bytes: { body } (null si no es JSON) o { tooLarge: true }. Si se
 * pasa, deja de leer pero no corta la conexión, para que llegue a responderse el 413.
 */
function readJsonBody(req, maxBytes) {
  if (Number(req.headers['content-length']) > maxBytes) return Promise.resolve({ tooLarge: true });
  return new Promise((resolve) => {
    let size = 0;
    const chunks = [];
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > maxBytes) {
        chunks.length = 0;
        req.pause();
        finish({ tooLarge: true });
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        finish({ body: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
      } catch {
        finish({ body: null });
      }
    });
    req.on('error', () => finish({ body: null }));
    req.on('close', () => finish({ body: null }));
  });
}

async function handleVoiceToken(req, res) {
  if (!BACKEND_URL || !PUBLISHABLE_KEY) {
    return json(res, 503, { error: 'backend_not_configured' });
  }
  if (!ELEVENLABS_API_KEY) {
    return json(res, 503, { error: 'voice_not_configured' });
  }

  const t0 = performance.now();
  const user = await requireUser(req, res);
  if (!user) return;
  if (!allow(user.id)) {
    return json(res, 429, { error: 'too_many_requests' }, { 'retry-after': '120' });
  }
  const tAuth = performance.now();

  // ?mode=text → URL firmada (WebSocket) para la charla solo texto; si no, token WebRTC para voz.
  const textMode = new URL(req.url ?? '/', 'http://localhost').searchParams.get('mode') === 'text';

  try {
    const url = textMode
      ? `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(AGENT_ID)}`
      : `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(AGENT_ID)}`;
    const el = await fetch(url, {
      headers: { 'xi-api-key': ELEVENLABS_API_KEY },
      signal: AbortSignal.timeout(10000),
    });
    // Tiempos visibles en DevTools (pestaña Network → Timing) para medir en producción.
    res.setHeader(
      'server-timing',
      `auth;dur=${Math.round(tAuth - t0)}, elevenlabs;dur=${Math.round(performance.now() - tAuth)}`
    );
    if (!el.ok) {
      console.error(`elevenlabs token error: ${el.status}`);
      return json(res, 502, { error: 'voice_provider_error' });
    }
    const body = await el.json();
    if (textMode) {
      if (typeof body.signed_url !== 'string') return json(res, 502, { error: 'voice_provider_error' });
      // ElevenLabs da la URL firmada por 15 minutos; la app la usa una sola vez.
      return json(res, 200, { signedUrl: body.signed_url, expiresInSec: 900 });
    }
    if (typeof body.token !== 'string') return json(res, 502, { error: 'voice_provider_error' });
    // ElevenLabs da el token por 15 minutos (exp del JWT); la app lo usa una sola vez y lo
    // descarta antes (tope de 5 minutos en memoria).
    return json(res, 200, { token: body.token, expiresInSec: 900 });
  } catch {
    return json(res, 502, { error: 'voice_provider_unreachable' });
  }
}

function studiesAvailable() {
  return Boolean(ANTHROPIC_API_KEY && BACKEND_URL && PUBLISHABLE_KEY);
}

async function handleStudyParse(req, res) {
  if (!BACKEND_URL || !PUBLISHABLE_KEY) {
    return json(res, 503, { error: 'backend_not_configured' });
  }
  if (!ANTHROPIC_API_KEY) {
    return json(res, 503, { error: 'studies_not_configured' });
  }
  const user = await requireUser(req, res);
  if (!user) return;
  // Leer un estudio cuesta créditos: 10 por hora por usuario alcanza de sobra.
  if (!allow(user.id, 'studies', 10, 60 * 60 * 1000)) {
    return json(res, 429, { error: 'too_many_requests' }, { 'retry-after': '600' });
  }

  // base64 agranda ~4/3; dejamos margen para el resto del JSON.
  const { body, tooLarge } = await readJsonBody(req, Math.ceil(STUDY_MAX_BYTES * 1.4) + 4096);
  if (tooLarge) return json(res, 413, { error: 'file_too_large' }, { connection: 'close' });
  if (!body || typeof body !== 'object') return json(res, 400, { error: 'invalid_body' });
  const { mediaType, data } = body;
  if (typeof mediaType !== 'string' || !STUDY_MEDIA_TYPES.includes(mediaType)) {
    return json(res, 415, { error: 'unsupported_type' });
  }
  if (typeof data !== 'string' || data.length === 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    return json(res, 400, { error: 'invalid_body' });
  }
  const bytes = Math.floor((data.length * 3) / 4);
  if (bytes > STUDY_MAX_BYTES) return json(res, 413, { error: 'file_too_large' });

  const out = await parseStudy({ apiKey: ANTHROPIC_API_KEY, mediaType, data });
  if (!out.ok) {
    // Nunca se registra el contenido ni la clave: solo el código.
    console.error(`studies parse error: ${out.error}`);
    // Al navegador no le llega el detalle del proveedor.
    if (out.error === 'not_a_study') return json(res, 422, { error: out.error });
    return json(res, 502, { error: 'study_read_failed' });
  }
  return json(res, 200, { result: out.result });
}

const server = createServer((req, res) => {
  let pathname;
  try {
    ({ pathname } = new URL(req.url ?? '/', 'http://localhost'));
  } catch {
    // Una ruta como "//" no se puede leer: sin esto, el error tiraba abajo el servidor.
    return json(res, 400, { error: 'bad_request' });
  }

  if (pathname === '/api/health') return json(res, 200, { ok: true });

  if (pathname === '/api/voice/token') {
    if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' }, { allow: 'GET' });
    handleVoiceToken(req, res).catch(() => {
      if (!res.headersSent) json(res, 500, { error: 'internal' });
    });
    return;
  }

  if (pathname === '/api/studies/status') {
    if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' }, { allow: 'GET' });
    return json(res, 200, { available: studiesAvailable() });
  }

  if (pathname === '/api/studies/parse') {
    if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' }, { allow: 'POST' });
    handleStudyParse(req, res).catch(() => {
      if (!res.headersSent) json(res, 500, { error: 'internal' });
    });
    return;
  }

  json(res, 404, { error: 'not_found' });
});

server.listen(PORT, HOST, () => {
  console.log(`gymcito api en http://${HOST}:${PORT}`);
});
