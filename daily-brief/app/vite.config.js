import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const base = process.env.BASE_PATH || '/';

// In `npm run dev` only, serve a clearly labelled sample edition at
// /api/latest so the app can be tried without the Worker. Builds never
// include it.
function sampleEdition() {
  return {
    name: 'sample-edition',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/latest', (req, res) => {
        res.setHeader('content-type', 'application/json');
        res.end(readFileSync(new URL('./dev/sample-edition.json', import.meta.url)));
      });
    },
  };
}

export default defineConfig({
  base,
  plugins: [
    sampleEdition(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      manifest: {
        name: 'Daily Brief',
        short_name: 'Daily Brief',
        description: "Today's top stories in short, readable summaries, with backstory and vocabulary.",
        lang: 'en-IN',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#fbfaf7',
        theme_color: '#fbfaf7',
        categories: ['news', 'education'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell plus the Latin subsets of the reading font.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}', '**/*-latin-*.woff2'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // The latest edition: network first, the saved copy when offline.
            urlPattern: ({ url }) => url.pathname.endsWith('/api/latest'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'brief-edition',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 2 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'images.unsplash.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'brief-photos',
              expiration: { maxEntries: 150, maxAgeSeconds: 7 * 24 * 3600, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
