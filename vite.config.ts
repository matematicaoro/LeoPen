import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));

export default defineConfig(() => {
  const base = process.env.LEO_BASE || "/LeoPen/";
  return {
    base,
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        useCredentials: true,
        manifestFilename: 'manifest-leopen-127.webmanifest',
        includeAssets: ['icons-official-127/*', 'favicon.ico', 'Manuale_Leo_Pen.pdf'],
        manifest: {
          id: base,
          name: 'Leo Pen - Lavagna PDF',
          short_name: 'Leo Pen',
          description: 'Lavagna matematica interattiva su PDF utilizzabile anche offline.',
          theme_color: '#0F172A',
          background_color: '#F4F6F9',
          display: 'standalone',
          start_url: base,
          scope: base,
          icons: [
            { src: 'icons-official-127/leopen-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons-official-127/leopen-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons-official-127/leopen-48.png', sizes: '48x48', type: 'image/png', purpose: 'any' },
            { src: 'icons-official-127/leopen-64.png', sizes: '64x64', type: 'image/png', purpose: 'any' },
            { src: 'icons-official-127/leopen-96.png', sizes: '96x96', type: 'image/png', purpose: 'any' },
            { src: 'icons-official-127/leopen-128.png', sizes: '128x128', type: 'image/png', purpose: 'any' },
            { src: 'icons-official-127/leopen-256.png', sizes: '256x256', type: 'image/png', purpose: 'any' },
            { src: 'icons-official-127/leopen-384.png', sizes: '384x384', type: 'image/png', purpose: 'any' },
            { src: 'icons-official-127/leopen-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff,woff2,pdf}'],
          maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
          navigateFallback: `${base}index.html`,
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Mantiene raggiungibile anche l'URL storico `manifest.webmanifest`, usato dalle installazioni esistenti:
      // contiene lo stesso manifest di `manifest-leopen-127.webmanifest`.
      {
        name: 'legacy-manifest-copy',
        apply: 'build',
        enforce: 'post',
        closeBundle: {
          order: 'post',
          handler(error?: Error): void {
            if (error) return;
            const distDir = path.resolve(__dirname, 'dist');
            const current = path.resolve(distDir, 'manifest-leopen-127.webmanifest');
            if (fs.existsSync(current)) {
              fs.copyFileSync(current, path.resolve(distDir, 'manifest.webmanifest'));
            }
          },
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
