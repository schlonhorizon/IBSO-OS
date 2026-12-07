import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiOrigin = `http://127.0.0.1:${process.env.PORT ?? 4101}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    strictPort: false,
    proxy: {
      "/api": apiOrigin,
      "/healthz": apiOrigin,
    },
  },
});
