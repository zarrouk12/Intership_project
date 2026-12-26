import { useLayoutEffect, useRef, useState } from "react";

/** Largeur disponible, suivie en continu : le texte garde sa taille, seul le tracé s'étire. */
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Graduations rondes couvrant l'intervalle, bornes comprises. Toujours deux au moins, même sans donnée. */
export function ticks(min: number, max: number, count = 5): number[] {
  const rough = (max - min || count) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough) ?? rough;
  const start = Math.floor(min / step);
  const end = Math.max(Math.ceil(max / step), start + 1);
  return Array.from({ length: end - start + 1 }, (_, index) => (start + index) * step);
}
