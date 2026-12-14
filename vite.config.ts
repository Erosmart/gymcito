import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Amplify Gen 3 define AMPLIFY_BACKEND_URL y AMPLIFY_BACKEND_PUBLISHABLE_KEY en cada build
// (y `local run` en el servidor de desarrollo). Las dos son públicas: la clave publicable solo da
// el rol `anon` o el del usuario con sesión, y la seguridad por fila de cada tabla protege los datos.
// Sin ellas (npm run dev sin backend) la app funciona en modo local, sin login.
export default defineConfig({
  plugins: [react()],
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
