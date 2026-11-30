import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['tests/**/*.test.js'],
    setupFiles: ['tests/helpers/chrome_ei_verkkoa.mjs'],
  },
});
