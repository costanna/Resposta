import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // El back solo admite este origen, así que mejor fallar que cambiar de puerto
    strictPort: true,
  },
})
