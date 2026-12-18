import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    // Phase 4.1: Tailwind v4 needs Safari 16.4+, Chrome 111+, Firefox 128+; target the same floor.
    target: ['es2022', 'chrome111', 'safari16', 'firefox128'],
    rollupOptions: {
      output: {
        // Charts are the heaviest dependency; keep them out of the first-load bundle.
        manualChunks: {
          charts: ['recharts'],
          vendor: ['react', 'react-dom', 'react-router-dom', '@tanstack/react-query'],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
