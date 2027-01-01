import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const git = (...a: string[]) => execFileSync("git", a, { cwd: import.meta.dirname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

function verzija() {
  const { version, repository } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string; repository: string };
  try {
    if (git("rev-parse", "--show-prefix") !== "web/") throw new Error();
    return { broj: version.replace(/\d+$/, (n) => String(Number(n) + Number(git("rev-list", "--count", "--first-parent", "HEAD")))), commit: git("rev-parse", "HEAD"), datum: git("show", "-s", "--format=%cI", "HEAD"), izmijenjeno: git("diff", "HEAD", "--name-only") !== "", repozitorij: repository };
  } catch { return { broj: version, repozitorij: repository }; }
}

export default defineConfig({
  define: { "import.meta.env.VERZIJA": JSON.stringify(verzija()) },
  plugins: [react()],
  build: { outDir: "../dist", emptyOutDir: true, assetsInlineLimit: 0 },
  server: { proxy: { "/api": "http://127.0.0.1:4180" } },
});
