import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" keeps the build portable: works on any sub-path, inside Electron (file://)
// and inside Capacitor (Android/iOS) without changes.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { outDir: "dist", sourcemap: false },
  server: { port: 5173, host: true },
});
