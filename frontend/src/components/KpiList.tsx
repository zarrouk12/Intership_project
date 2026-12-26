/** Indicateurs métier : relevés, valeur mesurée, cible et part du chemin parcourue. */
import type { KpiProgress } from "@/api/types";
import { formatDecimal, formatPercent } from "@/lib/format";
import { Sparkline } from "./charts/Sparkline";
import { EmptyState, Meter } from "./ui";

export function KpiList({ kpis }: { kpis: KpiProgress[] }) {
  if (!kpis.length) return <EmptyState label="Aucun indicateur rattaché." />;
  const show = (kpi: KpiProgress, value?: number | null) =>
    value == null ? "non mesuré" : `${formatDecimal(value)}${kpi.unit ? ` ${kpi.unit}` : ""}`;
  return (
    <ul className="records">
      {kpis.map((kpi) => (
        <li key={kpi.id} className="record">
          <span className="record-main">
            <strong>{kpi.name}</strong>
            <span>
              Départ {show(kpi, kpi.baseline_value)}, aujourd'hui {show(kpi, kpi.current_value)}, cible{" "}
              {show(kpi, kpi.target_value)}
            </span>
          </span>
          {kpi.history && (
            <Sparkline
              values={[...(kpi.baseline_value == null ? [] : [kpi.baseline_value]), ...kpi.history.map((item) => item.value)]}
              target={kpi.target_value}
              label={`Évolution de ${show(kpi, kpi.baseline_value)} à ${show(kpi, kpi.current_value)}`}
            />
          )}
          <span className="record-progress">
            {formatPercent(kpi.progress_percent ?? 0)}
            <Meter ratio={(kpi.progress_percent ?? 0) / 100} />
          </span>
        </li>
      ))}
    </ul>
  );
}
