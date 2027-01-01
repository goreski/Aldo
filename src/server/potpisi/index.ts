import { datoteka } from "./datoteka.ts";
import type { NacinPotpisa } from "./potpis.ts";
import { izWindowsa } from "./windows.ts";

export const NACINI_POTPISA: Record<string, NacinPotpisa> = { windows: izWindowsa, datoteka };
