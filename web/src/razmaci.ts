type PoljeTeksta = HTMLInputElement | HTMLTextAreaElement;

export const smijeUrediti = (p: { type: string; autocomplete: string; readOnly: boolean }) =>
  ["text", "tel", "email", "url", "textarea"].includes(p.type) && !p.autocomplete.includes("password") && !p.readOnly;

function uredi(p: EventTarget | null): void {
  if (!(p instanceof HTMLInputElement || p instanceof HTMLTextAreaElement) || !smijeUrediti(p) || p.closest("[popover]")) return;
  const t = p.value.trim();
  if (t === p.value) return;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(p) as PoljeTeksta, "value")!.set!.call(p, t);
  p.dispatchEvent(new Event("input", { bubbles: true }));
}

export function pratiRazmake(): void {
  document.addEventListener("focusout", (e) => uredi(e.target), true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target instanceof HTMLInputElement && !e.target.getAttribute("aria-activedescendant")) uredi(e.target);
  }, true);
  document.addEventListener("paste", (e) => {
    const p = e.target, t = e.clipboardData?.getData("text") ?? "";
    if (!(p instanceof HTMLInputElement) || !smijeUrediti(p) || t === t.trim() || p.maxLength < 0) return;
    if (p.value.length - (p.selectionEnd! - p.selectionStart!) + t.length <= p.maxLength) return;
    e.preventDefault();
    document.execCommand("insertText", false, t.trim());
  }, true);
}
