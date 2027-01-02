import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { serviceWorker } from './pwa/plugin'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), serviceWorker()],
  base: '/',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
