import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/trail-gpx-to-print/',
  plugins: [react()],
  test: {
    passWithNoTests: true,
  },
})
