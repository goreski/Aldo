import { join, resolve } from "node:path";
import { kopirajPrijeNadogradnje } from "./azuriranje.ts";

Object.defineProperty(process, "type", { value: undefined });
const kopija = kopirajPrijeNadogradnje(resolve(process.env.ALDO_PODACI!), join(import.meta.dirname, ".."));
if (kopija) console.log(`Prije nadogradnje podaci su kopirani u ${kopija}`);
await import("./server/index.ts");
