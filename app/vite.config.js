import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH is set by the Pages deploy (e.g. /shortly/); local dev serves from /.
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // We apply updates ourselves when the app is in the background (see pwa.js),
      // so a deploy never reloads the page mid-story.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'Shortly: news worth knowing',
        short_name: 'Shortly',
        description:
          'The news worth knowing from the last 24 hours: India and the world, without crime, accidents and gossip.',
        lang: 'en-IN',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f6f5f2',
        theme_color: '#c2410c',
        categories: ['news'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        // Daily Brief lives at <base>brief/ with its own service worker.
        navigateFallbackDenylist: [/\/brief\//],
        cleanupOutdatedCaches: true,
        // Control the page on first visit so its images land in the cache;
        // updates still wait (no skipWaiting) until pwa.js applies them.
        clientsClaim: true,
        runtimeCaching: [
          {
            // The hourly feed: always try the network, fall back to the last copy.
            urlPattern: ({ url }) => url.pathname.endsWith('/news.json'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'shortly-news',
              networkTimeoutSeconds: 6,
              expiration: { maxEntries: 2 },
              cacheableResponse: { statuses: [200] },
              plugins: [
                {
                  // Mark answers that came from the cache (network down or too slow),
                  // so the app can say it is showing saved news.
                  cachedResponseWillBeUsed: async ({ cachedResponse }) => {
                    if (!cachedResponse) return null;
                    const headers = new Headers(cachedResponse.headers);
                    headers.set('X-Shortly-From-Cache', '1');
                    return new Response(await cachedResponse.blob(), {
                      status: cachedResponse.status,
                      statusText: cachedResponse.statusText,
                      headers,
                    });
                  },
                },
              ],
            },
          },
          {
            // Story images from news sites (cross-origin, so opaque responses).
            urlPattern: ({ request, sameOrigin }) => !sameOrigin && request.destination === 'image',
            handler: 'CacheFirst',
            options: {
              cacheName: 'shortly-images',
              expiration: { maxEntries: 90, maxAgeSeconds: 3 * 24 * 3600, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { host: true },
});
