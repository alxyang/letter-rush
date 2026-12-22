import { defineConfig } from 'vitest/config';

// Relative paths, so the build works from any folder on any static host.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'] },
});
