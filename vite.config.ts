import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves the app from /CMD/
const base = process.env.GITHUB_PAGES ? '/CMD/' : '/'

export default defineConfig({
  base,
  define: {
    __BUILD__: JSON.stringify(new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' }))
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'CMD тренажёр',
        short_name: 'CMD',
        description: 'Тренажёр командной строки Windows: от первых команд до bat-скриптов',
        lang: 'ru',
        theme_color: '#0b1f6b',
        background_color: '#0b1f6b',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}']
      }
    })
  ],
  test: {
    include: ['src/**/*.test.ts']
  }
})
