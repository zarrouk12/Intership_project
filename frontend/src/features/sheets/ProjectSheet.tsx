/** Fiche projet : le dossier tel que le comité l'examine, du besoin au chiffrage. */
import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { api } from "@/api/client";
import type { ProjectSheet as Sheet } from "@/api/types";
import { Page, PageHeader } from "@/app/Layout";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { Radar } from "@/components/charts/Radar";
import { CashPanel } from "@/components/charts/panels";
import { KpiList } from "@/components/KpiList";
import { EmptyState, ErrorState, KeyValue, Loading, Section, Status } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { useOpportunity } from "@/features/opportunities/queries";
import { PHASE_LABELS, formatDecimal, formatEuro, formatPercent, severityLabel } from "@/lib/format";
import { CommitteePanel } from "./CommitteePanel";
import { useProjectSheet } from "./queries";

function Need({ sheet }: { sheet: Sheet }) {
  const { context, pain_points, desired_outcome } = sheet.as_is;
  return (
    <Section title="Le besoin">
      <div className="prose stack-text">
        <p>{context ?? "Le fonctionnement actuel n'est pas décrit."}</p>
        {pain_points && (
          <p>
            <strong>Ce qui coince. </strong>
            {pain_points}
          </p>
        )}
        {desired_outcome && (
          <p>
            <strong>Résultat attendu. </strong>
            {desired_outcome}
          </p>
        )}
      </div>
    </Section>
  );
}

function Solution({ recommendation }: { recommendation: Sheet["recommendation"] }) {
  const reasons = recommendation.fired_rules.filter((rule) => rule.satisfied);
  const missing = recommendation.fired_rules.filter((rule) => !rule.satisfied);
  return (
    <Section title={`Solution recommandée : ${recommendation.ai_type_label ?? "à qualifier"}`}>
      <div className="prose stack-text">
        {recommendation.solution_pattern && <p>{recommendation.solution_pattern}</p>}
        {reasons.length > 0 && (
          <>
            <h3>Pourquoi celle-ci</h3>
            <ul className="bullets">
              {reasons.map((rule) => (
                <li key={rule.code}>{rule.label}</li>
              ))}
            </ul>
          </>
        )}
        {missing.length > 0 && (
          <>
            <h3>À sécuriser</h3>
            <ul className="bullets">
              {missing.map((rule) => (
                <li key={rule.code} className={rule.blocking ? "alert-text" : undefined}>
                  {rule.label}
                  {rule.blocking && " (bloquant)"}
                </li>
              ))}
            </ul>
          </>
        )}
        {recommendation.guardrails.length > 0 && (
          <>
            <h3>Garde-fous à mettre en place</h3>
            <ul className="bullets">
              {recommendation.guardrails.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </>
        )}
        {recommendation.alternatives.length > 0 && (
          <p className="muted">
            Écarté : {recommendation.alternatives.map((item) => `${item.label} (${item.reason})`).join(", ")}
          </p>
        )}
      </div>
    </Section>
  );
}

function Risks({ risks }: { risks: Sheet["risks"] }) {
  return (
    <Section title="Risques et conformité" note={risks.length > 0 && "Probabilité × impact, sur 25"}>
      {risks.length === 0 ? (
        <EmptyState label="Aucun risque déclaré." />
      ) : (
        <ul className="records">
          {risks.map((risk) => (
            <li key={risk.title} className="record">
              <span className="record-main">
                <strong>{risk.title}</strong>
                <span>{risk.mitigations.join(" ; ") || "Aucune action de réduction prévue"}</span>
              </span>
              <span className={risk.score >= 16 ? "alert-text" : undefined}>
                {severityLabel(risk.severity)} ({risk.score})
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

const scored = (priority: Sheet["priority"]) => priority.contributions.some((item) => item.value !== 0);

function Profile({ priority }: { priority: Sheet["priority"] }) {
  const average = (criterion: string) => priority.portfolio_average[criterion] ?? 0;
  return (
    <ChartPanel
      title="Forces et faiblesses"
      legend={[
        { label: "Ce dossier", color: "var(--series-1)" },
        { label: "Moyenne du portefeuille", color: "var(--muted)", dashed: true },
      ]}
      table={{
        columns: ["Critère", "Ce dossier", "Moyenne"],
        rows: priority.contributions.map((item) => [
          item.label,
          Math.round(item.value),
          Math.round(average(item.criterion)),
        ]),
      }}
    >
      <Radar
        axes={priority.contributions.map((item) => ({
          label: item.label,
          value: item.value,
          average: average(item.criterion),
        }))}
      />
    </ChartPanel>
  );
}

function Priority({ priority }: { priority: Sheet["priority"] }) {
  const { can } = useAuth();
  return (
    <section className="aside-block">
      <h2>Score de priorité</h2>
      {!scored(priority) ? (
        <p className="muted">Pas encore évalué : les six critères sont notés lors de l'instruction.</p>
      ) : (
        <>
          <p className="score-lead">
            <strong>{Math.round(priority.priority_score)}</strong> sur 100
          </p>
          <p className="muted">
            {priority.rank ? `Rang ${priority.rank} sur ${priority.portfolio_size}` : "Pas encore classé"}
            {priority.wave && `, vague ${priority.wave}`}
          </p>
          {priority.risk_penalty > 0 && (
            <KeyValue label="Pénalité de risque" value={`− ${formatDecimal(priority.risk_penalty)}`} />
          )}
        </>
      )}
      <details className="disclosure">
        <summary>Comment le score est calculé</summary>
        <p className="muted">{priority.formula}</p>
        {can("portfolio.prioritize") && (
          <Link className="link" to="/portefeuille">
            Régler les critères dans le portefeuille
          </Link>
        )}
      </details>
    </section>
  );
}

function BusinessCase({ data }: { data: NonNullable<Sheet["business_case"]> }) {
  return (
    <section className="aside-block">
      <h2>Chiffrage</h2>
      {data.tco_eur === 0 && data.annual_benefit_eur === 0 ? (
        <p className="muted">Ni coût ni gain saisi pour l'instant.</p>
      ) : (
        <>
          <KeyValue label={`Coût total sur ${data.horizon_years} ans`} value={formatEuro(data.tco_eur)} />
          <KeyValue label="Gains annuels" value={formatEuro(data.annual_benefit_eur)} />
          <KeyValue label="Retour sur investissement" value={formatPercent(data.roi_percent)} />
          <KeyValue
            label="Investissement récupéré en"
            value={data.payback_months ? `${formatDecimal(data.payback_months)} mois` : "Non atteint"}
          />
        </>
      )}
    </section>
  );
}

export default function ProjectSheet() {
  const { can } = useAuth();
  const id = Number(useParams().id);
  const { data: sheet, isLoading, error } = useProjectSheet(id);
  const { data: opportunity } = useOpportunity(id);
  const [printError, setPrintError] = useState<unknown>(null);

  // La fenêtre s'ouvre pendant le clic : ouverte après la réponse, elle serait bloquée.
  async function print() {
    setPrintError(null);
    const page = window.open("", "_blank");
    try {
      const { data } = await api.get(`/sheets/opportunity/${id}/export`, {
        params: { format: "html" },
        responseType: "blob",
      });
      const url = URL.createObjectURL(new Blob([data], { type: "text/html" }));
      if (page) {
        page.opener = null;
        page.location.href = url;
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (failure) {
      page?.close();
      setPrintError(failure);
    }
  }

  const people = sheet && [
    ["Département", opportunity?.department_name],
    ["Sponsor", sheet.identity.sponsor],
    ["Responsable métier", sheet.identity.business_owner],
    ["Responsable technique", sheet.identity.technical_owner],
  ];

  return (
    <>
      <PageHeader
        title={sheet?.title ?? "Fiche projet"}
        subtitle={
          sheet && (
            <>
              {sheet.code}, {PHASE_LABELS[sheet.identity.phase]?.toLowerCase() ?? sheet.identity.phase},{" "}
              <Status code={sheet.identity.status} />
            </>
          )
        }
        actions={
          sheet && (
            <>
              {can("opportunity.update") && (
                <Link className="btn" to={`/opportunites/${id}/modifier`}>
                  Modifier
                </Link>
              )}
              <button type="button" className="btn" onClick={print}>
                Version imprimable
              </button>
            </>
          )
        }
      />
      <Page>
        {isLoading && <Loading />}
        {error && <ErrorState error={error} />}
        {printError != null && <ErrorState error={printError} />}
        {sheet && (
          <>
            <dl className="summary">
              {people?.map(([label, name]) => (
                <div className="figure" key={label}>
                  <dt>{label}</dt>
                  <dd className={name ? "figure-name" : "muted"}>{name || "À désigner"}</dd>
                </div>
              ))}
            </dl>
            <div className="sheet">
              <aside>
                <CommitteePanel opportunityId={id} sheet={sheet} />
                <Priority priority={sheet.priority} />
                {sheet.business_case && <BusinessCase data={sheet.business_case} />}
              </aside>
              <div>
                <Need sheet={sheet} />
                <div className="chart-pair">
                  {scored(sheet.priority) && <Profile priority={sheet.priority} />}
                  {sheet.business_case && sheet.business_case.tco_eur > 0 && (
                    <CashPanel data={sheet.business_case} title="Quand c'est rentable" />
                  )}
                </div>
                <Solution recommendation={sheet.recommendation} />
                <Section title="Indicateurs de réussite">
                  <KpiList kpis={sheet.kpis} />
                </Section>
                <Risks risks={sheet.risks} />
              </div>
            </div>
          </>
        )}
      </Page>
    </>
  );
}
