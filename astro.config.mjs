import { once } from 'node:events';
import { createServer } from 'node:http';
import vercel from '@astrojs/vercel';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

const onVercel = process.env.VERCEL === '1';
const productionHost = onVercel && process.env.VERCEL_PROJECT_PRODUCTION_URL;

export default defineConfig({
  site:
    process.env.SITE_URL ||
    (productionHost ? 'https://' + productionHost : 'https://modernpunk.dev'),
  adapter: onVercel ? vercel() : undefined,
  outDir: onVercel ? './.vercel/astro-build' : './dist',
  integrations: [
    mdx(),
    sitemap(),
    {
      name: 'reader-feedback',
      hooks: {
        // Static Astro preview accepts proxy settings but does not load dev middleware.
        'astro:config:setup': async ({ command, updateConfig, injectRoute }) => {
          if (command === 'dev')
            injectRoute({
              pattern: '/dev/animation-playground',
              entrypoint: './src/dev/animation-playground.astro',
            });
          if (onVercel) {
            injectRoute({
              pattern: '/api/feedback/[...entry]',
              entrypoint: './server/vercel-feedback.ts',
              prerender: false,
            });
            return;
          }
          if (command !== 'preview') return;
          const { feedbackHandler } = await import('./server/feedback.mts');
          const api = createServer(feedbackHandler()).listen(0, '127.0.0.1');
          await once(api, 'listening');
          api.unref();
          const address = api.address();
          if (!address || typeof address === 'string') throw new Error('Missing feedback listener');
          updateConfig({
            vite: {
              preview: {
                proxy: {
                  '/api/feedback/': {
                    target: 'http://127.0.0.1:' + address.port,
                    changeOrigin: false,
                  },
                },
              },
            },
          });
        },
        'astro:server:setup': async ({ server }) => {
          if (onVercel) return;
          const { feedbackHandler } = await import('./server/feedback.mts');
          server.middlewares.use(feedbackHandler(true));
        },
      },
    },
  ],
  fonts: [
    {
      provider: fontProviders.google(),
      name: 'IBM Plex Sans',
      cssVariable: '--font-ibm-plex-sans',
      fallbacks: ['sans-serif'],
    },
  ],
  vite: {
    plugins: [tailwindcss()],
    server: {
      watch: {
        usePolling: true,
        interval: 100,
      },
    },
  },
});
