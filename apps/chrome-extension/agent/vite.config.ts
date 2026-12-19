import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [tailwind()],
  build: {
    target: "chrome120",
    rollupOptions: {
      input: { panel: "sidepanel.html", worker: "src/background/worker.ts" },
      output: { entryFileNames: "[name].js" },
    },
  },
});
