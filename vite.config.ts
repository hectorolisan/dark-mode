import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) =>
  mode === "content"
    ? {
        // content scripts cannot use imports, so this one is built apart, in a single file
        build: {
          emptyOutDir: false,
          copyPublicDir: false,
          rolldownOptions: { input: "src/content.ts", output: { format: "iife", entryFileNames: "content.js" } },
        },
      }
    : {
        base: "./",
        build: {
          // inlined data: URLs would be blocked by the manifest CSP
          assetsInlineLimit: 0,
          rolldownOptions: {
            input: { popup: "index.html", background: "src/background.ts" },
            // the manifest needs a fixed name for the service worker
            output: { entryFileNames: ({ name }) => (name === "background" ? "[name].js" : "assets/[name]-[hash].js") },
          },
        },
        plugins: [tailwindcss()],
      },
);
