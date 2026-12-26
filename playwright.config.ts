import { defineConfig } from '@playwright/test'

const PORT = 4179
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${PORT}/Receptapp/`, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', trace: 'retain-on-failure', hasTouch: true },
  // Emulerade skärmstorlekar i Chromium. Ersätter inte test på en riktig iPhone eller iPad.
  projects: [
    { name: 'mobil', use: { viewport: { width: 375, height: 740 }, isMobile: true } },
    { name: 'surfplatta', use: { viewport: { width: 820, height: 1180 } } },
    { name: 'liggande', use: { viewport: { width: 1180, height: 820 } }, grep: /@layout/ },
    { name: 'mobil-liggande', use: { viewport: { width: 740, height: 360 }, isMobile: true }, grep: /@layout/ },
  ],
  // Samma undermapp som på GitHub Pages, så att relativa sökvägar prövas på riktigt.
  webServer: { command: `npx vite preview --base /Receptapp/ --port ${PORT} --strictPort`, url: `http://localhost:${PORT}/Receptapp/`, reuseExistingServer: false },
})
