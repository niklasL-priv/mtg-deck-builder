import { defineConfig } from '@playwright/test';

// Chromium-Pfad optional über PW_CHROMIUM (z. B. /opt/pw-browsers/chromium in Cloud-Umgebungen).
const executablePath = process.env.PW_CHROMIUM;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'off',
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: {
    command: 'npx vite --port 5173',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
});
