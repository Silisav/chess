import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  build: {
    // The licences of everything shipped, linked from the settings screen.
    license: { fileName: 'licences.txt' },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
