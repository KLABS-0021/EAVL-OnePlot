// Normal build: an installable web app that works offline (PWA).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'OnePlot Lab',
        short_name: 'OnePlot Lab',
        description: 'One venue plot for lighting, sound and LED.',
        theme_color: '#1F5FD6',
        background_color: '#FFFFFF',
        display: 'standalone',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,mjs}'], maximumFileSizeToCacheInBytes: 6 * 1024 * 1024 },
    }),
  ],
});
