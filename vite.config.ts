import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({command}) => {
  const isBuild = command === 'build';
  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(isBuild
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: [
                'icon.svg',
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
              ],
              manifest: {
                id: '/',
                name: 'Holographic New Year 2027',
                short_name: 'NY 2027',
                description:
                  'Interactive holographic New Year celebration with fireworks, music, cloth swap, VR studio, video reel export, and shareable cards.',
                theme_color: '#02050c',
                background_color: '#02050c',
                display: 'standalone',
                start_url: '/',
                scope: '/',
                icons: [
                  {
                    src: '/pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,avif,woff,woff2}'],
                maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
                runtimeCaching: [
                  {
                    urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'google-fonts-cache',
                      expiration: {
                        maxEntries: 12,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {statuses: [0, 200]},
                    },
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'gstatic-fonts-cache',
                      expiration: {
                        maxEntries: 12,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {statuses: [0, 200]},
                    },
                  },
                ],
              },
              devOptions: {
                enabled: false,
              },
            }),
          ]
        : [
            {
              name: 'pwa-dev-noop',
              enforce: 'pre',
              resolveId(id) {
                if (id === 'virtual:pwa-register') return '\0virtual:pwa-register';
                return null;
              },
              load(id) {
                if (id === '\0virtual:pwa-register') {
                  return 'export function registerSW() { return () => Promise.resolve(); }';
                }
                return null;
              },
              configureServer(server) {
                server.middlewares.use((req, res, next) => {
                  const url = req.url?.split('?')[0] ?? '';
                  if (url === '/@vite-plugin-pwa/pwa-entry-point-loaded') {
                    res.setHeader('Content-Type', 'application/javascript');
                    res.end('export default function registerDevSW() {}\n');
                    return;
                  }
                  if (url === '/dev-sw.js' || url === '/sw.js') {
                    res.setHeader('Content-Type', 'application/javascript');
                    res.end(
                      "self.addEventListener('install', () => self.skipWaiting());\n" +
                        "self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister()));\n"
                    );
                    return;
                  }
                  next();
                });
              },
            } satisfies Plugin,
          ]),
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'lucide-react',
        'three',
        'three/examples/jsm/controls/OrbitControls.js',
        'three/examples/jsm/environments/RoomEnvironment.js',
        'qrcode',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
