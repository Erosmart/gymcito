import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Completa dist/sw.js con la lista de archivos de este build: la app entera queda disponible sin
 * señal y cada versión publicada instala su propio caché.
 */
function offlineManifest(): Plugin {
  let outDir = 'dist';
  let files: string[] = [];
  return {
    name: 'gymcito-offline-manifest',
    apply: 'build',
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
      if (/^([a-z]:|\/)/i.test(config.build.outDir)) outDir = config.build.outDir;
    },
    generateBundle(_options, bundle) {
      files = Object.values(bundle)
        .filter((f) => {
          if (/\.(html|map)$/.test(f.fileName)) return false;
          // La conversación por voz necesita internet: su SDK (el más pesado) no se guarda.
          if (f.type === 'chunk') return !f.moduleIds.some((id) => /@elevenlabs|livekit/.test(id));
          // De la tipografía, solo el alfabeto latino.
          return !/\.woff2?$/.test(f.fileName) || /-latin-wght-normal/.test(f.fileName);
        })
        .map((f) => `/${f.fileName}`)
        .sort();
    },
    closeBundle() {
      const path = join(outDir, 'sw.js');
      const html = readFileSync(join(outDir, 'index.html'), 'utf8');
      const version = createHash('sha256').update(html).update(files.join()).digest('hex').slice(0, 12);
      const sw = readFileSync(path, 'utf8')
        .replace("'__VERSION__'", JSON.stringify(version))
        .replace("['__FILES__']", JSON.stringify(files));
      if (sw.includes('__FILES__') || sw.includes('__VERSION__')) {
        throw new Error('public/sw.js: no se encontraron los marcadores');
      }
      writeFileSync(path, sw);
    },
  };
}

// Amplify Gen 3 define AMPLIFY_BACKEND_URL y AMPLIFY_BACKEND_PUBLISHABLE_KEY en cada build
// (y `local run` en el servidor de desarrollo). Las dos son públicas: la clave publicable solo da
// el rol `anon` o el del usuario con sesión, y la seguridad por fila de cada tabla protege los datos.
// Sin ellas (npm run dev sin backend) la app funciona en modo local, sin login.
export default defineConfig({
  plugins: [react(), offlineManifest()],
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? ''),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ''
    ),
  },
  server: {
    host: true,
    // /api (token del coach de voz) lo atiende server/index.mjs: correlo con `npm run dev:api`.
    proxy: {
      '/api': { target: process.env.GYMCITO_API_URL ?? 'http://127.0.0.1:8787', changeOrigin: false },
    },
  },
});
