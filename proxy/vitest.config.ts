import { defineConfig } from 'vitest/config';

// Les sources seulement : `dist/` contient les mêmes tests, compilés.
export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
