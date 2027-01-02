import { defineConfig, devices } from '@playwright/test'

const PORT = 5210
/** O app instalável só existe no build: sem service worker em desenvolvimento. */
const APP_PORT = 5211
const NO_SUPABASE = { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }

/**
 * Os testes NUNCA falam com a produção: o servidor sobe com as variáveis do
 * Supabase vazias (variáveis do processo vencem o .env.local), nunca reaproveita
 * um servidor já aberto, e e2e/support/test.ts bloqueia qualquer outra origem.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'pt-BR',
    timezoneId: 'America/Belem',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    actionTimeout: 5_000,
  },
  projects: [
    { name: 'computador', testIgnore: /app\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'celular', use: { ...devices['Pixel 7'] }, testIgnore: /app\.spec/, grep: /@celular/ },
    { name: 'app', testMatch: /app\.spec/, use: { ...devices['Pixel 7'], baseURL: `http://127.0.0.1:${APP_PORT}` } },
  ],
  webServer: [
    {
      command: `npx vite --host 127.0.0.1 --port ${PORT} --strictPort`,
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: false,
      env: NO_SUPABASE,
    },
    {
      command: `npx vite build --outDir node_modules/.cache/app-e2e --emptyOutDir && npx vite preview --outDir node_modules/.cache/app-e2e --host 127.0.0.1 --port ${APP_PORT} --strictPort`,
      url: `http://127.0.0.1:${APP_PORT}`,
      reuseExistingServer: false,
      env: NO_SUPABASE,
    },
  ],
})
