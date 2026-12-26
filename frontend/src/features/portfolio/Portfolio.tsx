/** Portefeuille classé : ce qu'on lance, dans quel ordre, et pourquoi. */
import { useState } from "react";

import type { PortfolioRow } from "@/api/types";
import { Page, PageHeader } from "@/app/Layout";
import { DataTable } from "@/components/DataTable";
import type { Column } from "@/components/DataTable";
import { Filters, distinct, matches } from "@/components/Filters";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { Columns } from "@/components/charts/Columns";
import { SolutionPanel } from "@/components/charts/panels";
import { CellMeter, ErrorState, Loading, Status } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { useReference } from "@/features/opportunities/queries";
import { formatEuro, plural } from "@/lib/format";
import { useUrlState } from "@/lib/useUrlState";
import PrioritizeDrawer from "./PrioritizeDrawer";
import { usePortfolio } from "./queries";

const COLUMNS: Column<PortfolioRow>[] = [
  { key: "titre", label: "Opportunité", sort: (row) => row.title,
    render: (row) => (
      <>
        <strong>{row.title}</strong>
        <span>{row.department_name ?? "Sans département"}</span>
      </>
    ) },
  { key: "rang", label: "Rang", numeric: true, sort: (row) => row.priority_rank,
    render: (row) => row.priority_rank ?? "Non classé" },
  { key: "score", label: "Score", numeric: true, first: "desc", sort: (row) => row.priority_score,
    render: (row) => (
      <CellMeter ratio={row.priority_score / 100}>
        <strong>{Math.round(row.priority_score)}</strong>
      </CellMeter>
    ) },
  { key: "vague", label: "Vague", numeric: true, wide: true, sort: (row) => row.wave,
    render: (row) => row.wave ?? "Non planifiée" },
  { key: "benefice", label: "Bénéfice annuel", numeric: true, first: "desc",
    sort: (row) => row.expected_benefit_eur, render: (row) => formatEuro(row.expected_benefit_eur) },
  { key: "risque", label: "Risque sur 25", numeric: true, first: "desc", sort: (row) => row.risk_score,
    render: (row) => <span className={row.risk_score >= 16 ? "alert-text" : undefined}>{row.risk_score}</span> },
  { key: "type", label: "Solution", wide: true, sort: (row) => row.ai_type_label,
    render: (row) => row.ai_type_label ?? "Non qualifiée" },
  { key: "phase", label: "Phase", wide: true, render: (row) => row.phase_label },
  { key: "statut", label: "Statut", sort: (row) => row.status, render: (row) => <Status code={row.status} /> },
];

/** Bénéfice attendu de chaque vague de lancement. */
function Waves({ rows }: { rows: PortfolioRow[] }) {
  const waves = [...new Set(rows.map((row) => row.wave ?? Infinity))].sort((a, b) => a - b).map((wave) => {
    const items = rows.filter((row) => (row.wave ?? Infinity) === wave);
    return { label: Number.isFinite(wave) ? `Vague ${wave}` : "Non planifiée", count: items.length, benefit: items.reduce((sum, row) => sum + row.expected_benefit_eur, 0) };
  });
  return (
    <ChartPanel
      title="Ce que rapporte chaque vague"
      note="Bénéfice annuel attendu"
      table={{
        columns: ["Vague", "Opportunités", "Bénéfice annuel"],
        rows: waves.map((wave) => [wave.label, wave.count, formatEuro(wave.benefit)]),
      }}
    >
      <Columns
        format={formatEuro}
        height={196}
        items={waves.map((wave) => ({
          label: `${wave.label}, ${plural(wave.count, "dossier")}`,
          values: [wave.benefit],
          colors: ["var(--series-1)"],
        }))}
      />
    </ChartPanel>
  );
}

export default function Portfolio() {
  const { can } = useAuth();
  const { read } = useUrlState();
  const { data, isLoading, error } = usePortfolio();
  const { data: reference } = useReference();
  const [prioritizing, setPrioritizing] = useState(false);

  const rows = (data ?? []).filter(
    (row) =>
      matches(read("q"), row.title, row.code) &&
      (!read("departement") || row.department_name === read("departement")) &&
      (!read("type") || row.ai_type === read("type")) &&
      (!read("phase") || row.phase === read("phase")) &&
      (!read("statut") || row.status === read("statut")) &&
      row.priority_score >= Number(read("score")),
  );
  const benefit = rows.reduce((sum, row) => sum + row.expected_benefit_eur, 0);
  const choices = (items?: { code: string; label: string }[]) =>
    (items ?? []).map((item) => ({ value: item.code, label: item.label }));

  return (
    <>
      <PageHeader
        title="Portefeuille"
        subtitle={data && `${plural(rows.length, "opportunité")}, ${formatEuro(benefit)} de bénéfice annuel attendu`}
        actions={
          can("portfolio.prioritize") && (
            <button type="button" className="btn" onClick={() => setPrioritizing(true)} disabled={!data}>
              Régler les critères
            </button>
          )
        }
      />
      <Page>
        <Filters
          search="Titre ou code"
          selects={[
            { key: "departement", label: "Département", all: "Tous",
              choices: distinct((data ?? []).map((row) => row.department_name)) },
            { key: "type", label: "Solution", all: "Toutes", choices: choices(reference?.ai_types) },
            { key: "phase", label: "Phase", all: "Toutes", choices: choices(reference?.phases) },
            { key: "statut", label: "Statut", all: "Tous", choices: choices(reference?.statuses) },
            { key: "score", label: "Score", all: "Tous",
              choices: [80, 70, 60, 50].map((value) => ({ value: String(value), label: `${value} et plus` })) },
          ]}
        />
        {isLoading && <Loading />}
        {error && <ErrorState error={error} />}
        {rows.length > 0 && (
          <div className="split split-even">
            <Waves rows={rows} />
            <SolutionPanel labels={rows.map((row) => row.ai_type_label)} />
          </div>
        )}
        {data && (
          <DataTable
            label="Opportunités du portefeuille"
            columns={COLUMNS}
            rows={rows}
            defaultSort="rang"
            href={(row) => `/fiches/${row.id}`}
            empty={
              data.length
                ? "Aucune opportunité ne correspond à ces filtres."
                : "Le portefeuille est vide. Il se remplit avec les opportunités déposées par les départements."
            }
          />
        )}
      </Page>
      {prioritizing && <PrioritizeDrawer rows={data ?? []} onClose={() => setPrioritizing(false)} />}
    </>
  );
}
