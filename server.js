// Servidor estático mínimo para producción (Railway u otro hosting con Node).
// Sin dependencias: sirve la carpeta dist generada por `npm run build`.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), 'dist');
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt', '.map']);
const gzipCache = new Map();

async function resolveFile(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const safePath = normalize(join(ROOT, decoded));
  if (safePath !== ROOT && !safePath.startsWith(ROOT + sep)) return null;
  try {
    const info = await stat(safePath);
    if (info.isFile()) return safePath;
    if (info.isDirectory()) {
      const indexPath = join(safePath, 'index.html');
      const indexInfo = await stat(indexPath);
      if (indexInfo.isFile()) return indexPath;
    }
  } catch {
    // no existe
  }
  return null;
}

function cacheControlFor(filePath) {
  // Los archivos de /assets llevan hash en el nombre: se pueden cachear para siempre.
  if (filePath.includes(`${sep}assets${sep}`)) return 'public, max-age=31536000, immutable';
  // index.html, sw.js y el manifest tienen que revalidarse para que lleguen las versiones nuevas.
  return 'no-cache';
}

const server = createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return;
    }

    const urlPath = (req.url || '/').split('?')[0].split('#')[0];

    if (urlPath === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('ok');
      return;
    }

    let filePath = await resolveFile(urlPath);
    let status = 200;

    if (!filePath) {
      // Un archivo con extensión que no existe es un 404 real; el resto cae en index.html (SPA).
      if (extname(urlPath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('No encontrado');
        return;
      }
      filePath = join(ROOT, 'index.html');
    }

    const ext = extname(filePath).toLowerCase();
    let body = await readFile(filePath);
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': cacheControlFor(filePath),
      'X-Content-Type-Options': 'nosniff',
    };

    const acceptsGzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
    if (COMPRESSIBLE.has(ext)) {
      headers.Vary = 'Accept-Encoding';
      if (acceptsGzip && body.length > 1024) {
        let zipped = gzipCache.get(filePath);
        if (!zipped) {
          zipped = gzipSync(body);
          gzipCache.set(filePath, zipped);
        }
        body = zipped;
        headers['Content-Encoding'] = 'gzip';
      }
    }

    headers['Content-Length'] = body.length;
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (err) {
    console.error('Error sirviendo', req.url, err);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Error interno');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Gymcito sirviendo dist en http://${HOST}:${PORT}`);
});
