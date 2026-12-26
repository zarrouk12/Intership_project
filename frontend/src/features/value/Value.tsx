/** Valeur du portefeuille : ce qu'il coûte, ce qu'il rapporte, ce qui est déjà mesuré. */
import type { ValueDashboard } from "@/api/types";
import { Page, PageHeader } from "@/app/Layout";
import { DataTable } from "@/components/DataTable";
import type { Column } from "@/components/DataTable";
import { KpiList } from "@/components/KpiList";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { Columns } from "@/components/charts/Columns";
import type { ColumnItem } from "@/components/charts/Columns";
import { CashPanel, DepartmentPanel } from "@/components/charts/panels";
import { CellMeter, ErrorState, Figure, Loading, Section } from "@/components/ui";
import { formatDecimal, formatEuro, formatPercent, plural } from "@/lib/format";
import { useValueDashboard } from "./queries";

type Row = ValueDashboard["roi_ranking"][number];

const columns = (best: number): Column<Row>[] => [
  { key: "projet", label: "Projet", sort: (row) => row.title,
    render: (row) => (
      <>
        <strong>{row.title}</strong>
        <span>{row.department_name ?? "Sans département"}</span>
      </>
    ) },
  { key: "cout", label: "Coût sur 3 ans", numeric: true, first: "desc", sort: (row) => row.tco_eur,
    render: (row) => formatEuro(row.tco_eur) },
  { key: "gains", label: "Gains annuels", numeric: true, first: "desc", sort: (row) => row.annual_benefit_eur,
    render: (row) => formatEuro(row.annual_benefit_eur) },
  { key: "recuperation", label: "Récupéré en", numeric: true, sort: (row) => row.payback_months,
    render: (row) => (row.payback_months ? `${formatDecimal(row.payback_months)} mois` : "Non atteint") },
  { key: "roi", label: "ROI", numeric: true, first: "desc", sort: (row) => row.roi_percent,
    render: (row) => (
      <CellMeter ratio={row.roi_percent / best}>
        <strong className={row.roi_percent < 0 ? "alert-text" : undefined}>{formatPercent(row.roi_percent)}</strong>
      </CellMeter>
    ) },
];

/** De ce qui est gagné à ce qui reste, une fois l'investissement et l'exploitation payés. */
function Breakdown({ portfolio }: { portfolio: ValueDashboard["portfolio"] }) {
  const { capex_eur, tco_eur, net_value_eur, cumulated_benefit_eur } = portfolio;
  // En cascade tant qu'il reste quelque chose ; sinon chaque montant part de zéro.
  const cascade = net_value_eur >= 0;
  const items: ColumnItem[] = [
    { label: "Gains", values: [cumulated_benefit_eur], colors: ["var(--series-1)"] },
    { label: "Investissement", values: [capex_eur], colors: ["var(--series-2)"],
      from: cascade ? cumulated_benefit_eur - capex_eur : 0 },
    { label: "Exploitation", values: [tco_eur - capex_eur], colors: ["var(--series-2)"],
      from: cascade ? net_value_eur : 0 },
    ...(cascade ? [{ label: "Valeur nette", values: [net_value_eur], colors: ["var(--step-5)"] }] : []),
  ];
  return (
    <ChartPanel
      title="Des gains à la valeur nette"
      note={`Sur ${portfolio.horizon_years} ans`}
      table={{
        columns: ["Poste", "Montant"],
        rows: [
          ["Gains", formatEuro(cumulated_benefit_eur)],
          ["Investissement", formatEuro(-capex_eur)],
          ["Exploitation", formatEuro(capex_eur - tco_eur)],
          ["Valeur nette", formatEuro(net_value_eur)],
        ],
      }}
    >
      <Columns items={items} format={formatEuro} height={256} />
    </ChartPanel>
  );
}

export default function Value() {
  const { data, isLoading, error } = useValueDashboard();
  const best = Math.max(...(data?.roi_ranking.map((row) => row.roi_percent) ?? []), 1);
  const { portfolio } = data ?? {};

  return (
    <>
      <PageHeader
        title="Valeur et ROI"
        subtitle={portfolio && `${plural(portfolio.projects, "projet chiffré", "projets chiffrés")}, sur 3 ans`}
      />
      <Page>
        {isLoading && <Loading />}
        {error && <ErrorState error={error} />}
        {data && portfolio && (
          <>
            <dl className="summary">
              <Figure
                label="Gains annuels attendus"
                value={formatEuro(portfolio.annual_benefit_eur)}
                note={`${formatEuro(portfolio.cumulated_benefit_eur)} cumulés sur 3 ans`}
              />
              <Figure label="Coût total sur 3 ans" value={formatEuro(portfolio.tco_eur)} />
              <Figure
                label="Retour sur investissement"
                value={formatPercent(portfolio.roi_percent)}
                note={`${formatEuro(portfolio.net_value_eur)} de valeur nette`}
              />
              <Figure
                label="Investissement récupéré en"
                value={
                  portfolio.average_payback_months
                    ? `${formatDecimal(portfolio.average_payback_months)} mois`
                    : "Non atteint"
                }
                note={portfolio.average_payback_months ? "en moyenne" : undefined}
              />
            </dl>

            {portfolio.projects > 0 && (
              <>
                <div className="split">
                  <CashPanel data={portfolio} />
                  <Breakdown portfolio={portfolio} />
                </div>
                <div className="split split-even">
                  <DepartmentPanel rows={data.by_department} />
                  <Section title="Indicateurs mesurés" note="Le trait pointillé est la cible">
                    <KpiList kpis={data.kpis} />
                  </Section>
                </div>
              </>
            )}

            <Section title="Projet par projet">
              <DataTable
                label="Coût, gains et retour de chaque projet"
                columns={columns(best)}
                rows={data.roi_ranking}
                defaultSort="roi"
                href={(row) => `/fiches/${row.id}`}
                empty="Aucun projet chiffré pour l'instant."
              />
            </Section>
          </>
        )}
      </Page>
    </>
  );
}
