import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import * as radnik from "pdfjs-dist/legacy/build/pdf.worker.mjs";

(globalThis as any).pdfjsWorker = radnik;
class Platna {
  create(w: number, h: number) { const canvas = new OffscreenCanvas(w, h); return { canvas, context: canvas.getContext("2d", { willReadFrequently: true }) }; }
  getNoAlphaContext(c: OffscreenCanvas) { return c.getContext("2d", { alpha: false, willReadFrequently: true }); }
  reset(p: { canvas: OffscreenCanvas }, w: number, h: number) { p.canvas.width = w; p.canvas.height = h; }
  destroy(p: { canvas: OffscreenCanvas | null; context: unknown }) { p.canvas = p.context = null; }
}
class Filtri {
  addFilter() { return "none"; }
  addHCMFilter() { return "none"; }
  addAlphaFilter() { return "none"; }
  addLuminosityFilter() { return "none"; }
  addKnockoutFilter() { return "none"; }
  addHighlightHCMFilter() { return "none"; }
  addSelectionHCMFilter() { return "none"; }
  addSelectionFilter() { return "none"; }
  createSelectionStyle() { return null; }
  destroy() {}
}
const dokument = { fonts: (self as any).fonts, createElement: () => { throw new Error("U pozadini nema stranice"); } };
export const getDocument = ({ standardFontDataUrl: _f, cMapUrl: _c, wasmUrl: _w, ...o }: any) =>
  pdfjs.getDocument({ ...o, ownerDocument: dokument, CanvasFactory: Platna, FilterFactory: Filtri, standardFontDataUrl: new URL("./pdf-pisma/", self.location.href).href, useWorkerFetch: false, isOffscreenCanvasSupported: true } as any);
