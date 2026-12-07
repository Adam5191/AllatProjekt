import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000, // Itt adhatod meg a kívánt portot
    host: true, // Opcionális: ha azt akarod, hogy a helyi hálózatról is elérhető legyen
    proxy: {
      '/api': 'http://localhost:3600',
      '/uploads': 'http://localhost:3600',
    },
  },
})
