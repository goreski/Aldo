import { spawnSync } from "node:child_process";
import { join } from "node:path";

const { status, error } = spawnSync(process.execPath, [...process.execArgv, join(import.meta.dirname, "pripremi.ts")], { stdio: "inherit" });
if (error) throw error;
if (status !== 0) process.exit(status ?? 1);
await import("./server/index.ts");
