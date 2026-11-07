import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// vite-plugin-pwa se configura en la fase 9 (manifest, iconos y service worker).
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
