import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dev server proxies /api to the backend, so the frontend never hard-codes a host.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      '/api': process.env.API_URL ?? 'http://localhost:8000',
      '/uploads': process.env.API_URL ?? 'http://localhost:8000',
    },
  },
})
