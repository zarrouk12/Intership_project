/** Vue d'un responsable : tout y est borné, côté serveur, à ses départements. */
import { Link } from "react-router-dom";

import type { KpiCardData } from "@/api/types";
import { Page, PageHeader } from "@/app/Layout";
import { IconPlus } from "@/components/Icons";
import { CashPanel, RiskPanel } from "@/components/charts/panels";
import { KpiList } from "@/components/KpiList";
import { EmptyState, ErrorState, Figure, Loading, Meter, Section, Status } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { formatDate, formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { PhaseColumns } from "./PhaseColumns";
import { useDepartmentDashboard } from "./queries";

const display = (kpi: KpiCardData) =>
  kpi.unit === "EUR" ? formatEuro(kpi.value) : kpi.unit === "%" ? formatPercent(kpi.value) : formatNumber(kpi.value);

export default function DepartmentDashboard() {
  const { can, user } = useAuth();
  const { data, isLoading, error } = useDepartmentDashboard();
  const names = data?.scope.is_organization_wide
    ? user?.organization.name
    : data?.scope.department_names.join(", ") || "Aucun département rattaché";

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        subtitle={names}
        actions={
          can("opportunity.create") && (
            <Link className="btn btn-primary" to="/opportunites/nouvelle">
              <IconPlus size={17} />
              Nouvelle opportunité
            </Link>
          )
        }
      />
      <Page>
        {isLoading && <Loading />}
        {error && <ErrorState error={error} />}
        {data && (
          <>
            <dl className="summary">
              {data.kpis.map((kpi) => (
                <Figure
                  key={kpi.key}
                  label={kpi.label}
                  value={display(kpi)}
                  note={kpi.key === "opportunities" ? undefined : kpi.hint}
                  alert={kpi.tone === "negative" && kpi.value > 0}
                />
              ))}
            </dl>

            <div className="split">
              <Section
                title="Opportunités les mieux classées"
                action={can("opportunity.read") && <Link to="/opportunites">Toutes les opportunités</Link>}
              >
                {data.opportunities.length === 0 ? (
                  <EmptyState label="Aucune opportunité pour l'instant. Déposez la première pour lancer son instruction." />
                ) : (
                  <ul className="records">
                    {data.opportunities.map((row) => (
                      <li key={row.id}>
                        <Link className="record" to={`/fiches/${row.id}`}>
                          <span className="record-main">
                            <strong>{row.title}</strong>
                            <span>
                              {row.ai_type_label ?? "Non qualifié"}, {row.phase_label.toLowerCase()}
                            </span>
                          </span>
                          <span className="record-status">
                            <Status code={row.status} />
                          </span>
                          <span className="ranking-score" title="Score de priorité sur 100">
                            {Math.round(row.priority_score)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
              {data.value && data.value.projects > 0 ? (
                <CashPanel data={data.value} title="Quand c'est rentable" />
              ) : (
                <PhaseColumns phases={data.phases} />
              )}
            </div>

            <div className="split split-even">
              <Section title="Projets" action={can("project.read") && <Link to="/projets">Tous les projets</Link>}>
                {data.projects.length === 0 ? (
                  <EmptyState label="Aucun projet. Un projet s'ouvre quand le comité approuve une fiche." />
                ) : (
                  <ul className="records">
                    {data.projects.map((project) => (
                      <li key={project.id}>
                        <Link className="record" to={`/projets/${project.id}`}>
                          <span className="record-main">
                            <strong>{project.name}</strong>
                            <span>
                              {project.phase_label}
                              {project.next_gate_date && `, gate le ${formatDate(project.next_gate_date)}`}
                            </span>
                          </span>
                          <span className="record-progress">
                            {formatPercent(project.progress)}
                            <Meter ratio={project.progress / 100} />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
              <RiskPanel risks={data.open_risks} />
            </div>

            {data.value && data.value.projects > 0 && (
              <div className="split split-even">
                <PhaseColumns phases={data.phases} />
                <Section title="Indicateurs métier" note="Le trait pointillé est la cible">
                  <KpiList kpis={data.kpi_progress} />
                </Section>
              </div>
            )}
          </>
        )}
      </Page>
    </>
  );
}
