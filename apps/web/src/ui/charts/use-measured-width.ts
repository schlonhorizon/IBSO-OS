import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

/** Feste Breite für SSR, Tests (jsdom misst 0) und den ersten Frame. */
export const FALLBACK_WIDTH = 640;

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Misst die Inhaltsbreite eines Elements per ResizeObserver (ganze Pixel). Ohne
 * ResizeObserver oder bei Breite 0 (nicht sichtbar) bleibt der letzte Wert bzw. der
 * Rückfallwert.
 */
export function useMeasuredWidth<T extends Element>(
  fallback = FALLBACK_WIDTH,
): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);

  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const apply = (next: number) => {
      const rounded = Math.floor(next);
      if (rounded > 0) setWidth(rounded);
    };
    apply(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries.at(-1);
      if (entry) apply(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
}
