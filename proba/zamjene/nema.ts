import { Odbijeno } from "../../src/ured.ts";

export const PORUKA = "U probi u pregledniku ovo ne radi. Za to instalirajte Aldo na svoje računalo";
const nema = (): never => { throw new Odbijeno(PORUKA); };

export { nema as execFileSync, nema as spawn, nema as spawnSync, nema as createTransport, nema as createServer, nema as request, nema as connect, nema as createInterface, nema as parseArgs, nema as receiveMessageOnPort };
export const isMainThread = true, parentPort = null, workerData = null;
export class Worker { constructor() { nema(); } }
export class MessageChannel { constructor() { nema(); } }
export class SignedXml { constructor() { nema(); } }
export class Pool { constructor() { nema(); } }
export class Client { constructor() { nema(); } }
export const types = {};
export const isIP = (a: string) => (/^(\d{1,3}\.){3}\d{1,3}$/.test(a) ? 4 : a.includes(":") ? 6 : 0);
export const tmpdir = () => "/privremeno", homedir = () => "/", type = () => "Preglednik", release = () => "bez servera";
export const fileURLToPath = (u: string | URL) => decodeURIComponent(new URL(u).pathname), pathToFileURL = (p: string) => new URL(`file://${p}`);
export const getConnInfo = () => ({ remote: {} }), serveStatic = () => (_: unknown, dalje: () => Promise<void>) => dalje();
export default { Pool, Client, types, createTransport: nema };
