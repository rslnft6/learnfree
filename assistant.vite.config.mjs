import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    rollupOptions: {
      input: fileURLToPath(new URL("./assistant.html", import.meta.url))
    }
  }
});
