const KLJUC = "mis", javlja = matchMedia("(any-hover: hover)");

export function pratiMis(): void {
  const oznaci = () => { document.documentElement.dataset.mis = ""; };
  if (javlja.matches || localStorage.getItem(KLJUC)) return oznaci();
  const pokret = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    removeEventListener("pointermove", pokret);
    localStorage.setItem(KLJUC, "1");
    oznaci();
  };
  addEventListener("pointermove", pokret);
}
