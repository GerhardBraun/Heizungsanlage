import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  base: '/Heizungsanlage/',
  // eigener Port (5173 Sternsinger, 5180/5181 Kirchenführer); strictPort: bei belegtem Port Fehler statt Ausweichen
  // – beim Start automatisch einen Browser-Tab öffnen
  server: { port: 5190, strictPort: true, open: true },
  preview: { port: 5191, strictPort: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['pwa-192x192.png'],
      manifest: {
        name: 'Heizungsanlage',
        short_name: 'Heizungsanlage',
        description: 'Beobachtungswerte der Heizungsanlage erfassen',
        start_url: '/Heizungsanlage/',
        scope: '/Heizungsanlage/',
        display: 'standalone',
        background_color: '#121212',
        theme_color: '#121212',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
})
