import { useLayoutEffect, useRef } from "react";

/** Anzahl der Verkleinerungsstufen; die Maßstäbe stehen als `--tafel-fit-<n>` in `tafeln.css`. */
export const FIT_STEPS = 6;

const FIT_ATTR = "data-fit";
const EDGE_TOLERANCE_PX = 0.5;

function hasOwnText(el: Element): boolean {
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      return true;
    }
  }
  return false;
}

/** Äußerste Elemente mit eigenem Text; ihre Kinder skalieren mit. */
function textElements(root: HTMLElement): HTMLElement[] {
  const found: HTMLElement[] = [];
  const walk = (parent: Element) => {
    for (const child of parent.children) {
      if (!(child instanceof HTMLElement)) continue;
      if (child.getAttribute("aria-hidden") === "true") continue;
      if (hasOwnText(child)) {
        // Frei positionierte, gedrehte Stempel gehören nicht zum Textfluss.
        if (getComputedStyle(child).position !== "absolute") found.push(child);
      } else {
        walk(child);
      }
    }
  };
  walk(root);
  return found;
}

function overflowsHorizontally(el: HTMLElement, root: HTMLElement): boolean {
  if (el.scrollWidth > el.clientWidth) return true;
  const box = el.getBoundingClientRect();
  if (box.width === 0) return false;
  const bounds = root.getBoundingClientRect();
  const style = getComputedStyle(root);
  const left = bounds.left + (Number.parseFloat(style.paddingLeft) || 0);
  const right = bounds.right - (Number.parseFloat(style.paddingRight) || 0);
  return (
    box.right > right + EDGE_TOLERANCE_PX || box.left < left - EDGE_TOLERANCE_PX
  );
}

/**
 * Verkleinert Texte in Token-Stufen (`data-fit="1"` bis `"6"`), bis das längste
 * Wort in eine Zeile passt. Umgebrochen wird nur an Leerzeichen, nie im Wort.
 */
export function fitWords(root: HTMLElement): void {
  const elements = textElements(root);
  for (const el of elements) {
    el.removeAttribute(FIT_ATTR);
  }
  for (const el of elements) {
    for (let step = 1; step <= FIT_STEPS; step += 1) {
      if (!overflowsHorizontally(el, root)) break;
      el.setAttribute(FIT_ATTR, String(step));
    }
  }
}

/**
 * Passt die Schrift der Texte unter dem Element an Breite und Textlänge an,
 * beim ersten Zeichnen, bei Textwechsel, Größenänderung und nach dem Laden der Schrift.
 */
export function useFitWords<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const lastKey = useRef("");

  // Ohne Abhängigkeiten: jede Darstellung prüft, ob sich Text oder Breite geändert haben.
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const key = `${root.textContent}|${root.clientWidth}`;
    if (key === lastKey.current) return;
    lastKey.current = key;
    fitWords(root);
  });

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const refit = () => {
      lastKey.current = `${root.textContent}|${root.clientWidth}`;
      fitWords(root);
    };
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(refit);
      observer.observe(root);
    }
    void document.fonts?.ready.then(refit);
    return () => observer?.disconnect();
  }, []);

  return ref;
}
