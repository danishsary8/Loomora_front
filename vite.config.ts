/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    {
      name: 'loomora-api-preconnect',
      apply: 'build',
      transformIndexHtml() {
        const base = loadEnv(mode, process.cwd()).VITE_API_URL
        if (!base || !URL.canParse(base)) return
        const url = new URL(base)
        if (url.protocol !== 'https:') return
        return [
          {
            tag: 'link',
            attrs: { rel: 'preconnect', href: url.origin, crossorigin: 'anonymous' },
            injectTo: 'head',
          },
        ]
      },
    },
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Loomora',
        short_name: 'Loomora',
        description: 'Plan your day, focus on it, and see how it really went.',
        start_url: '/today',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#F7F5EF',
        background_color: '#F7F5EF',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      injectManifest: {
        // The whole app shell (JS, CSS, fonts, icons) is cached so it opens offline.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff,woff2}'],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        experimentalMinChunkSize: 15_000,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
}))
