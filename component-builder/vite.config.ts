import os from "node:os";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  cacheDir: path.join(os.tmpdir(), "rw-component-builder-vite-cache"),
  plugins: [react()],
});
