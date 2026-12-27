import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const notices = {
  name: "distribution-notices",
  transformIndexHtml(html) {
    const text = readFileSync("THIRD_PARTY.txt", "utf8").replaceAll("--", "—");
    return html + "\n<!--\n" + text + "\n-->\n";
  },
};

export default defineConfig(({ mode }) => ({
  plugins: [notices, ...(mode === "offline" ? [viteSingleFile()] : [])],
  build: {
    outDir: mode === "offline" ? "offline" : "dist",
    chunkSizeWarningLimit: 1200,
  },
  server: { host: "127.0.0.1" },
}));
