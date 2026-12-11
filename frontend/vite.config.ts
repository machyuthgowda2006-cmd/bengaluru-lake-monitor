import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The API runs on :8000 by default; the dev server forwards /api and /media so the browser sees one
// origin. LAKES_API / LAKES_WEB_PORT let the browser tests run on their own ports beside a dev session.
const api = process.env.LAKES_API ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.LAKES_WEB_PORT ?? 5173),
    strictPort: true,
    proxy: { '/api': api, '/media': api },
  },
})
