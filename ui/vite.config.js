// The screens are built into engine/ui and served by the engine. For `npm run dev`, run the engine on port 5077
// with COLE_TESTER_TOKEN=dev and the questions are passed through to it.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: { outDir: '../engine/ui', emptyOutDir: true, assetsInlineLimit: 0 },
  server: { proxy: { '/api': 'http://127.0.0.1:5077', '/suite.html': 'http://127.0.0.1:5077', '/state': 'http://127.0.0.1:5077', '/testing': 'http://127.0.0.1:5077', '/laptop': 'http://127.0.0.1:5077', '/android': 'http://127.0.0.1:5077', '/hello': 'http://127.0.0.1:5077' } },
})
