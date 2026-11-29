import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 240_000,
  use: { baseURL: "http://127.0.0.1:4173", trace: "off" },
  webServer: { command: "npx vite preview --port 4173 --host 127.0.0.1", port: 4173, reuseExistingServer: true },
  reporter: [["list"]],
});
