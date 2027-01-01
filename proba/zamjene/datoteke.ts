import { memfs } from "memfs";

const { fs } = memfs({}, "/");
export default fs;
export const { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, lstatSync, readlinkSync, realpathSync, copyFileSync, cpSync, createReadStream, createWriteStream, openSync, closeSync, readSync, chmodSync, constants } = fs;
