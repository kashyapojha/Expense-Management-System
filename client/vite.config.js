import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // The page calls /api on the Vite origin; forward those requests to Express.
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
})