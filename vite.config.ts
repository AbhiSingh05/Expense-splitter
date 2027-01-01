import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// "single" mode poori app ko ek HTML file mein banata hai.
export default defineConfig(({ mode }) => ({
  base: "./",
  publicDir: mode === "single" ? false : "public",
  plugins: [react(), { name: "no-manifest", transformIndexHtml: (html) => (mode === "single" ? html.replace(/<!-- pwa -->[^]*<!-- \/pwa -->\n/, "") : html) }, ...(mode === "single" ? [viteSingleFile()] : [])],
}));
