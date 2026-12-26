/**
 * Tests de bout en bout : la vraie interface construite, la vraie API, une base neuve.
 *
 * Playwright démarre lui-même les deux serveurs, sur des ports qui ne gênent pas ceux du
 * développement. E2E_CHANNEL (chrome, msedge) emploie un navigateur déjà installé.
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { defineConfig, devices } from "@playwright/test";

const API_PORT = 8100;
const WEB_PORT = 4173;
const backend = fileURLToPath(new URL("../backend", import.meta.url));
const python =
  [`${backend}/.venv/Scripts/python.exe`, `${backend}/.venv/bin/python`].find((path) => existsSync(path)) ?? "python";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    channel: process.env.E2E_CHANNEL,
    locale: "fr-FR",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `"${python}" -m tests.e2e_server ${API_PORT}`,
      cwd: backend,
      url: `http://127.0.0.1:${API_PORT}/health`,
      timeout: 60_000,
    },
    {
      command: `npx tsc -b && npx vite build --logLevel warn && npx vite preview --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      env: { VITE_API_TARGET: `http://127.0.0.1:${API_PORT}`, VITE_API_URL: "/api/v1" },
      url: `http://127.0.0.1:${WEB_PORT}`,
      // Les erreurs de compilation s'écrivent sur la sortie standard, masquée par défaut.
      stdout: "pipe",
      timeout: 60_000,
    },
  ],
});
