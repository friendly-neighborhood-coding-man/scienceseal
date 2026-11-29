import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: process.env.SCIENCESEAL_BASE ?? "/",
  define: { "process.env.NODE_DEBUG": "false" },
  build: { target: "es2022", chunkSizeWarningLimit: 2000 },
  test: { include: ["tests/**/*.test.ts"] },
} as any);
