import { defineConfig, loadEnv, type Plugin, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import type { ServerResponse } from 'node:http'
import { tuneNetwork } from './shared/nodeNet.ts'

tuneNetwork()

type Handler = (req: Request) => Promise<Response>

/** Runs the Edge handler inside `vite dev` / `vite preview` so no extra CLI is needed. */
function localApi(): Plugin {
  const mount = (middlewares: Connect.Server, load: () => Promise<Handler>) => {
    middlewares.use('/api/ai-parse', (req: Connect.IncomingMessage, res: ServerResponse) => {
      void (async () => {
        const chunks: Buffer[] = []
        let size = 0
        for await (const chunk of req) {
          size += (chunk as Buffer).length
          if (size > 4_000_000) { res.statusCode = 413; res.end(); return }
          chunks.push(chunk as Buffer)
        }
        const headers = new Headers()
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
        const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
        const request = new Request(`http://${req.headers.host ?? 'localhost'}/api/ai-parse`, {
          method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined,
        })
        const response = await (await load())(request)
        res.statusCode = response.status
        response.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(Buffer.from(await response.arrayBuffer()))
      })().catch(() => { res.statusCode = 500; res.end() })
    })
  }
  return {
    name: 'local-api',
    configureServer(server) {
      mount(server.middlewares, async () => (await server.ssrLoadModule('/api/ai-parse.ts')).default as Handler)
    },
    configurePreviewServer(server) {
      mount(server.middlewares, async () => (await import('./api/ai-parse.ts')).default)
    },
  }
}

export default defineConfig(({ mode }) => {
  // Server-only secrets for local dev. Nothing here is exposed to the client bundle.
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ''))) process.env[k] ??= v
  return {
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
    plugins: [
      react(),
      tailwindcss(),
      localApi(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'Dietro — Calorie & Nutrition Tracker',
          short_name: 'Dietro',
          description: 'Local-first calorie and macro tracker with AI logging.',
          theme_color: '#000000',
          background_color: '#000000',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          icons: [
            { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: { mode: process.platform === 'android' ? 'development' : 'production', navigateFallbackDenylist: [/^\/api\//] },
      }),
    ],
  }
})
