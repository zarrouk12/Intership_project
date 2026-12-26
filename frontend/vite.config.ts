import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    port: 5173,
    // L'API passe par la même origine : le cookie de session reste SameSite.
    proxy: { "/api": { target: process.env.VITE_API_TARGET ?? "http://127.0.0.1:8000" } },
  },
});
