import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  const rawBase = process.env.VITE_BASE_PATH || '/';
  const basePath = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  return {
    base: basePath,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'icon.svg',
          'sw-notifications.js',
        ],
        manifest: {
          id: basePath,
          name: 'FMIP — Financial Market Intelligence Platform',
          short_name: 'FMIP',
          description:
            'Real-time financial intelligence across 9 global markets including Wall St (NYSE/NASDAQ), Tokyo, Cairo, London and Gulf exchanges.',
          theme_color: '#0B1120',
          background_color: '#0B1120',
          display: 'standalone',
          start_url: basePath,
          scope: basePath,
          icons: [
            {
              src: `${basePath}pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${basePath}pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${basePath}pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          importScripts: [`${basePath}sw-notifications.js`],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,csv}'],
          globIgnores: ['404.html', '**/Screenshot_*', '**/SKILL_*'],
          maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/FMIP\/api\//,
            /^\/src\//,
            /^\/assets\//,
            /\.[a-z0-9]+$/i,
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      {
        name: 'rewrite-html-base-icons',
        transformIndexHtml(html: string): string {
          return html.replace(
            /href="\/((?:favicon[^"]*|icon\.svg[^"]*|apple-touch-icon\.png[^"]*|pwa-[^"]*))"/g,
            `href="${basePath}$1"`,
          );
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          // For subpath static hosting (e.g. GitHub Pages /FMIP/), materialize HTML entry points
          // for every SPA route and bind configuredBase in 404.html so refreshes return HTTP 200
          // directly without ever redirecting back to the root domain.
          const normalizedBase = basePath.replace(/\/$/, '');
          if (normalizedBase && fs.existsSync(distDir)) {
            const notFoundPath = path.join(distDir, '404.html');
            if (fs.existsSync(notFoundPath)) {
              const raw404 = fs.readFileSync(notFoundPath, 'utf8');
              fs.writeFileSync(
                notFoundPath,
                raw404.replace("var configuredBase = '';", `var configuredBase = '${normalizedBase}';`),
              );
            }

            const indexPath = path.join(distDir, 'index.html');
            if (fs.existsSync(indexPath)) {
              const indexHtml = fs.readFileSync(indexPath, 'utf8');
              const staticRoutes = [
                'markets',
                'stocks',
                'watchlists',
                'sectors',
                'technical',
                'fundamental',
                'economic',
                'news',
                'scanner',
                'recommendations',
                'shariah',
                'statistical',
                'forecasting',
                'portfolio',
                'risk',
                'visualizations',
                'ai-analyst',
                'reports',
                'disclosures',
                'gold',
                'calculators',
                'updates',
                'settings',
                'admin',
              ];
              for (const route of staticRoutes) {
                fs.writeFileSync(path.join(distDir, `${route}.html`), indexHtml);
                const routeDir = path.join(distDir, route);
                fs.mkdirSync(routeDir, { recursive: true });
                fs.writeFileSync(path.join(routeDir, 'index.html'), indexHtml);
              }
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname),
      },
    },
    build: {
      chunkSizeWarningLimit: 1200,
      rolldownOptions: {
        output: {
          manualChunks(id: string): string | undefined {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('echarts') || id.includes('zrender')) return 'vendor-echarts';
            if (id.includes('lightweight-charts')) return 'vendor-charts';
            if (id.includes('firebase')) return 'vendor-firebase';
            if (id.includes('jspdf') || id.includes('html2canvas-pro')) return 'vendor-pdf';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react') || id.includes('scheduler') || id.includes('zustand')) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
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
