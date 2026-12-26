/** Panneaux repris tels quels sur plusieurs écrans. */
import type { ReactNode } from "react";

import { formatEuro, plural } from "@/lib/format";
import { Bars } from "./Bars";
import { CashFlow, cashTable } from "./CashFlow";
import type { CashInput } from "./CashFlow";
import { ChartPanel } from "./ChartPanel";
import { RiskMap } from "./RiskMap";
import type { RiskPoint } from "./RiskMap";
import { EmptyState, Section } from "@/components/ui";

export function CashPanel({
  data,
  title = "Quand l'investissement est récupéré",
  height,
}: {
  data: CashInput;
  title?: string;
  height?: number;
}) {
  return (
    <ChartPanel
      title={title}
      note={`Solde cumulé sur ${data.horizon_years} ans, à rythme constant`}
      table={cashTable(data)}
    >
      <CashFlow data={data} height={height} />
    </ChartPanel>
  );
}

export function RiskPanel({ risks }: { risks: RiskPoint[] }) {
  if (!risks.length) {
    return (
      <Section title="Risques ouverts">
        <EmptyState label="Aucun risque ouvert." />
      </Section>
    );
  }
  return (
    <ChartPanel
      title="Risques ouverts"
      note={plural(risks.length, "risque")}
      table={{
        columns: ["Risque", "Probabilité", "Impact", "Score"],
        rows: risks.map((risk) => [risk.title, risk.probability, risk.impact, risk.score]),
      }}
    >
      <RiskMap risks={risks} />
    </ChartPanel>
  );
}

export function DepartmentPanel({
  rows,
  action,
}: {
  rows: { department: string; cumulated_benefit_eur: number; tco_eur: number }[];
  action?: ReactNode;
}) {
  return (
    <ChartPanel
      title="Ce que chaque département rapporte et coûte"
      legend={[
        { label: "Gains sur 3 ans", color: "var(--series-1)" },
        { label: "Coût total sur 3 ans", color: "var(--series-2)" },
      ]}
      table={{
        columns: ["Département", "Gains sur 3 ans", "Coût total sur 3 ans"],
        rows: rows.map((row) => [row.department, formatEuro(row.cumulated_benefit_eur), formatEuro(row.tco_eur)]),
      }}
      action={action}
    >
      <Bars
        colors={["var(--series-1)", "var(--series-2)"]}
        format={formatEuro}
        items={rows.map((row) => ({ label: row.department, values: [row.cumulated_benefit_eur, row.tco_eur] }))}
      />
    </ChartPanel>
  );
}

/** Répartition des besoins par type de solution. */
export function SolutionPanel({ labels }: { labels: (string | null | undefined)[] }) {
  const counts = new Map<string, number>();
  for (const label of labels) counts.set(label ?? "Non qualifiée", (counts.get(label ?? "Non qualifiée") ?? 0) + 1);
  const rows = [...counts].sort((a, b) => b[1] - a[1]);
  return (
    <ChartPanel
      title="Solutions recommandées"
      note="Nombre de dossiers"
      table={{ columns: ["Solution", "Dossiers"], rows }}
    >
      <Bars format={String} items={rows.map(([label, count]) => ({ label, values: [count] }))} />
    </ChartPanel>
  );
}
