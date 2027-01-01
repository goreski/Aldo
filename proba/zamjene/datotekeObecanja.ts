import fs from "./datoteke.ts";

export const { readFile, writeFile, open, rename, rm, stat, readdir, realpath, mkdtemp, mkdir } = fs.promises;
export const cp = async (od: string, u: string, o?: object) => fs.cpSync(od, u, o);
