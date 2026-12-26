/**
 * Matrice impact et faisabilité.
 *
 * Chaque bulle porte son rang de priorité, celui de la liste voisine, et sa surface suit
 * le bénéfice attendu. Deux points qui se recouvrent
 * sont écartés, et un trait relie alors le numéro à sa position exacte.
 */
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import type { MatrixPoint } from "@/api/types";
import { EmptyState } from "@/components/ui";
import { formatEuro, plural } from "@/lib/format";

const HEIGHT = 440;
/** Rayons extrêmes : le plus petit laisse lire le rang, le plus grand ne masque pas ses voisins. */
const RADIUS = [13, 27];
const NARROW_RADIUS = [11, 16];
const PAD = 30;
/** Marge haute et basse : les noms des zones s'y lisent sans être recouverts. */
const PAD_Y = 42;

interface Placed {
  point: MatrixPoint;
  x: number;
  y: number;
  left: number;
  top: number;
  radius: number;
}

/** Écarte les points trop proches, pas à pas, sans sortir du cadre. */
export function spread(points: Placed[], width: number, height: number): Placed[] {
  const placed = points.map((item) => ({ ...item }));
  for (let round = 0; round < 160; round += 1) {
    let moved = false;
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i];
        const b = placed[j];
        const dx = b.left - a.left;
        const dy = b.top - a.top;
        const distance = Math.hypot(dx, dy);
        const gap = a.radius + b.radius + 2;
        if (distance >= gap) continue;
        moved = true;
        // Deux points confondus partent dans une direction propre à leur rang.
        const angle = distance > 0.01 ? Math.atan2(dy, dx) : (i * 2.4 + j) % (2 * Math.PI);
        const push = (gap - distance) / 2 + 0.2;
        a.left -= Math.cos(angle) * push;
        a.top -= Math.sin(angle) * push;
        b.left += Math.cos(angle) * push;
        b.top += Math.sin(angle) * push;
      }
    }
    for (const item of placed) {
      item.left = Math.max(PAD, Math.min(width - PAD, item.left));
      item.top = Math.max(PAD_Y, Math.min(height - PAD_Y, item.top));
    }
    if (!moved) break;
  }
  return placed;
}

/** L'axe commence à la dizaine sous la plus petite valeur, sans masquer le seuil de 50. */
const axisStart = (values: number[]) => Math.max(0, Math.min(40, Math.floor((Math.min(...values) - 4) / 10) * 10));

export function ImpactMatrix({
  points: all,
  active,
  onActive,
}: {
  points: MatrixPoint[];
  active: number | null;
  onActive: (id: number | null) => void;
}) {
  // Un dossier jamais noté vaut 0 partout : le placer écraserait l'échelle des autres.
  const points = useMemo(() => all.filter((p) => p.impact > 0 || p.feasibility > 0), [all]);
  const unscored = all.length - points.length;
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const fromX = axisStart(points.map((p) => p.feasibility));
  const fromY = axisStart(points.map((p) => p.impact));
  const richest = Math.max(...points.map((p) => p.benefit), 1);
  const scaleX = (value: number) => PAD + ((value - fromX) / (100 - fromX)) * (width - 2 * PAD);
  const scaleY = (value: number) => HEIGHT - PAD_Y - ((value - fromY) / (100 - fromY)) * (HEIGHT - 2 * PAD_Y);

  const placed = useMemo(
    () =>
      width === 0
        ? []
        : spread(
            [...points]
              .sort((a, b) => (a.priority_rank ?? 999) - (b.priority_rank ?? 999))
              .map((point) => {
                const x = scaleX(point.feasibility);
                const y = scaleY(point.impact);
                const share = Math.sqrt(Math.max(0, point.benefit) / richest);
                const [small, large] = width < 460 ? NARROW_RADIUS : RADIUS;
                const radius = small + share * (large - small);
                return { point, x, y, left: x, top: y, radius };
              }),
            width,
            HEIGHT,
          ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, width],
  );

  if (!points.length) return <EmptyState label="Aucune opportunité à positionner." />;

  const current = placed.find((item) => item.point.id === active);
  const midX = scaleX(50);
  const midY = scaleY(50);

  return (
    <figure className="matrix">
      <div className="matrix-axis-y">Impact métier, de {fromY} à 100</div>
      <div className="matrix-plot" ref={frame} style={{ height: HEIGHT }}>
        {width > 0 && (
          <>
            <svg width={width} height={HEIGHT} aria-hidden="true">
              <rect className="matrix-target" x={midX} y={0} width={width - midX} height={midY} />
              <path className="matrix-rule" d={`M${midX} 0V${HEIGHT}M0 ${midY}H${width}`} />
              {placed.map(
                ({ point, x, y, left, top }) =>
                  Math.hypot(left - x, top - y) > 9 && (
                    <g key={point.id} className="matrix-leader">
                      <path d={`M${x} ${y}L${left} ${top}`} />
                      <circle cx={x} cy={y} r={2} />
                    </g>
                  ),
              )}
            </svg>
            <span className="matrix-zone" style={{ right: 10, top: 8 }}>
              À lancer en priorité
            </span>
            <span className="matrix-zone" style={{ left: 10, top: 8 }}>
              À étudier
            </span>
            <span className="matrix-zone" style={{ right: 10, bottom: 8 }}>
              Gain rapide
            </span>
            <span className="matrix-zone" style={{ left: 10, bottom: 8 }}>
              À écarter
            </span>
            {placed.map(({ point, left, top, radius }) => (
              <Link
                key={point.id}
                to={`/fiches/${point.id}`}
                className={[
                  "matrix-point",
                  point.quadrant === "prioritaire" && "target",
                  point.id === active && "active",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{ left, top, width: radius * 2, height: radius * 2 }}
                aria-label={`${point.title}, impact ${point.impact}, faisabilité ${point.feasibility}`}
                onMouseEnter={() => onActive(point.id)}
                onMouseLeave={() => onActive(null)}
                onFocus={() => onActive(point.id)}
                onBlur={() => onActive(null)}
              >
                {point.priority_rank ?? "·"}
              </Link>
            ))}
            {current && (
              <div
                className="matrix-tip"
                style={{
                  left: Math.max(8, Math.min(width - 248, current.left - 120)),
                  ...(current.top > 150 ? { bottom: HEIGHT - current.top + current.radius + 8 } : { top: current.top + current.radius + 8 }),
                }}
              >
                <strong>{current.point.title}</strong>
                Impact {current.point.impact}, faisabilité {current.point.feasibility}
                <br />
                Bénéfice attendu {formatEuro(current.point.benefit)}
                <br />
                {current.point.ai_type_label ?? "Non qualifié"}
              </div>
            )}
          </>
        )}
      </div>
      <figcaption className="matrix-axis-x">
        Faisabilité technique, de {fromX} à 100. La taille suit le bénéfice attendu.
        {unscored > 0 && ` ${plural(unscored, "dossier")} à noter avant de figurer ici.`}
      </figcaption>
    </figure>
  );
}
