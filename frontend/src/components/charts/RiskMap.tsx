/** Carte des risques : probabilité × impact, avec le détail de la case choisie. */
import { useState } from "react";

import { plural } from "@/lib/format";

export interface RiskPoint {
  id: number;
  title: string;
  probability: number;
  impact: number;
  score: number;
}

const LEVELS = [1, 2, 3, 4, 5];
const zone = (score: number) => (score >= 16 ? "critical" : score >= 10 ? "high" : score >= 5 ? "medium" : "low");

export function RiskMap({ risks }: { risks: RiskPoint[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const cells = new Map<string, RiskPoint[]>();
  for (const risk of risks) {
    const key = `${risk.probability}-${risk.impact}`;
    cells.set(key, [...(cells.get(key) ?? []), risk]);
  }
  // Sans choix, le détail montre la case la plus grave.
  const worst = [...risks].sort((a, b) => b.score - a.score)[0];
  const open = picked ?? (worst ? `${worst.probability}-${worst.impact}` : null);
  const detail = open ? (cells.get(open) ?? []) : [];

  return (
    <div className="riskmap">
      <span className="riskmap-y">Probabilité</span>
      <div className="riskmap-grid">
        {[...LEVELS].reverse().map((probability) =>
          LEVELS.map((impact) => {
            const key = `${probability}-${impact}`;
            const items = cells.get(key);
            const className = `riskmap-cell ${zone(probability * impact)}`;
            return items ? (
              <button
                key={key}
                type="button"
                className={className}
                aria-pressed={key === open}
                aria-label={`${plural(items.length, "risque")}, probabilité ${probability}, impact ${impact}`}
                onClick={() => setPicked(key)}
                onMouseEnter={() => setPicked(key)}
              >
                <span>{items.length}</span>
              </button>
            ) : (
              <span key={key} className={className} />
            );
          }),
        )}
      </div>
      <span className="riskmap-x">
        <span>Faible</span>Impact<span>Fort</span>
      </span>
      {detail.length > 0 && (
        <div className="riskmap-detail" aria-live="polite">
          <span className="muted">
            Probabilité {detail[0].probability}, impact {detail[0].impact}
          </span>
          <ul>
            {detail.slice(0, 3).map((risk) => (
              <li key={risk.id}>{risk.title}</li>
            ))}
            {detail.length > 3 && <li className="muted">et {plural(detail.length - 3, "autre")}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
