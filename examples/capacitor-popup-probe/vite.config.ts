import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const entry = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  build: {
    rollupOptions: {
      // probe-frame and probe-landed are served from a second origin, so they
      // must be real build outputs rather than SPA routes.
      input: {
        main: entry('./index.html'),
        probeFrame: entry('./probe-frame.html'),
        probeLanded: entry('./probe-landed.html'),
      },
    },
  },
})
