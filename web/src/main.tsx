import "@fontsource-variable/geist/wght.css";
import "./stil.css";
import { createRoot } from "react-dom/client";
import { pratiGreske } from "./greske.ts";
import { ucitajJezik } from "./jezik.ts";
import { pratiMis } from "./mis.ts";
import { pratiRazmake } from "./razmaci.ts";
import { prikaz, primijeni } from "./prikaz.ts";

primijeni({});
pratiMis();
pratiGreske();
pratiRazmake();
await ucitajJezik(prikaz.jezik ?? "hr");
const { Aplikacija } = await import("./Aplikacija.tsx");
createRoot(document.getElementById("app")!).render(<Aplikacija />);
