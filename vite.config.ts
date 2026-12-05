import adapter from "@sveltejs/adapter-static";
import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import { demosPlugin } from "./vite-plugin-demos.ts";
import { shikiPlugin } from "./vite-plugin-shiki.ts";
import { functionsMixins } from "vite-plugin-functions-mixins";

export default defineConfig({
  // as the quick start says: without it, the minifier rewrites light-dark()
  build: { cssTarget: "esnext" },
  plugins: [
    sveltekit({
      compilerOptions: { runes: true },
      adapter: adapter(),
      paths: {
        relative: false,
        base: (process.env.BASE_PATH || "") as "" | `/${string}`,
        origin: process.env.ORIGIN || undefined,
      },
      prerender: { handleHttpError: "warn" },
    }),
    demosPlugin(),
    shikiPlugin(),
    functionsMixins(),
  ],
});
