import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Scryfall sendet `access-control-allow-origin: *` (inkl. Preflight für POST),
// daher ist kein Dev-Proxy nötig. Siehe README.
export default defineConfig({
  plugins: [react()],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
