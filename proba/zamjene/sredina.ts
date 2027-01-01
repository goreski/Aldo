import { Buffer } from "buffer";
import process from "process";

const g = globalThis as any, p = process as any;
g.Buffer = Buffer;
g.process = p;
g.global = globalThis;
g.setImmediate ??= (f: (...a: unknown[]) => void, ...a: unknown[]) => setTimeout(f, 0, ...a);
Object.assign(p, { env: { ALDO_PAKET: "1" }, platform: "linux", arch: "wasm", version: "", umask: () => 0, uptime: () => performance.now() / 1000, memoryUsage: () => ({ rss: 0, heapUsed: 0 }) });
Object.defineProperty(Number.prototype, "unref", { value() { return this; }, configurable: true });

const B = Buffer as any, uTekst = B.prototype.toString, od = B.from;
B.prototype.toString = function (oblik?: string, ...a: number[]) {
  return oblik === "base64url" ? uTekst.call(this, "base64", ...a).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "") : uTekst.call(this, oblik, ...a);
};
B.from = (v: unknown, oblik?: unknown, ...a: unknown[]) => (oblik === "base64url" ? od((v as string).replaceAll("-", "+").replaceAll("_", "/"), "base64") : od(v, oblik, ...a));
