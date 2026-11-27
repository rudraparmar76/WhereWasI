import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      input: { dashboard: 'dashboard.html', popup: 'popup.html', panel: 'panel.html', reminder: 'reminder.html', worker: 'src/worker.ts' },
      output: { entryFileNames: '[name].js' },
    },
  },
})
