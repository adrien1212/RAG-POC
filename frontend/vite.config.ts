import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The backend has no CORS config: proxy API calls to Spring Boot.
    proxy: {
      '/files': 'http://localhost:8080',
      '/conversations': 'http://localhost:8080',
    },
  },
})
