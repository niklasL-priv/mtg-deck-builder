import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Erzeugt beim Build `sw.js` aus scripts/sw.template.js und trägt die
 * gehashten Build-Dateien als Precache-Liste ein (App-Shell offline).
 * Eigenes Mini-Plugin statt Abhängigkeit (vite-plugin-pwa/workbox).
 */
function serviceWorker(): Plugin {
  return {
    name: 'mtg-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const precache = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon.svg', ...files];
      const version = Date.now().toString(36);
      const source = readFileSync('scripts/sw.template.js', 'utf8')
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify(precache));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// Scryfall sendet `access-control-allow-origin: *` (inkl. Preflight für POST),
// daher ist kein Dev-Proxy nötig. Siehe README.
export default defineConfig({
  plugins: [react(), serviceWorker()],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
