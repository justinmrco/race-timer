import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  // Vite's preload wrapper touches `document`, which breaks the scramble worker.
  build: { target: 'esnext', modulePreload: false },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['cubing'] }, // its search worker breaks when pre-bundled
  plugins: [
    VitePWA({
      registerType: 'prompt', // never reload by itself: a solve may be running
      manifest: {
        name: 'Race cube timer',
        short_name: 'Race timer',
        description: 'A playful 3x3 timer where every solve is a race along a track.',
        display: 'standalone',
        background_color: '#ffd92e',
        theme_color: '#ff6f9c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,wasm,png}'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
      },
    }),
  ],
});
