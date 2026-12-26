/** Maturité IA : où en est l'organisation, et ce qui bloque un passage en production. */
import { useState } from "react";
import { Link } from "react-router-dom";

import type { DimensionScore, Readiness } from "@/api/types";
import { Page, PageHeader } from "@/app/Layout";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { DotProfile } from "@/components/charts/DotProfile";
import { Gauge } from "@/components/charts/Gauge";
import { FormDialog } from "@/components/FormDialog";
import { EmptyState, ErrorState, KeyValue, Loading, Section } from "@/components/ui";
import { useSites } from "@/features/admin/queries";
import { useAuth } from "@/features/auth/auth";
import { formatDecimal, formatPercent, plural } from "@/lib/format";
import DiagnosticDrawer from "./DiagnosticDrawer";
import { exportCsv } from "./exportCsv";
import { useAssessments, useCreateAssessment, useReadiness } from "./queries";

/** Chaque niveau de maturité couvre vingt points du score global. */
const LEVEL_SPAN = 20;

/** Aucune campagne : on l'ouvre ici, ou on apprend qui peut le faire. */
function FirstCampaign({ onCreate }: { onCreate: () => void }) {
  const { can } = useAuth();
  const allowed = can("diagnostic.answer");
  return (
    <Section
      title="Aucune campagne de diagnostic"
      action={
        allowed && (
          <button type="button" className="btn btn-primary" onClick={onCreate}>
            Ouvrir une campagne
          </button>
        )
      }
    >
      <EmptyState
        label={
          allowed
            ? "Ouvrez une campagne pour noter votre organisation, dimension par dimension, et voir ce qui bloque un passage en production."
            : "Votre rôle ne permet pas d'ouvrir une campagne. Un responsable de département, un contributeur métier, le DSI ou le Data Office peut le faire."
        }
      />
      {!allowed && can("user.create") && (
        <p>
          <Link className="btn" to="/administration">
            Gérer les utilisateurs
          </Link>
        </p>
      )}
    </Section>
  );
}

function Position({ data }: { data: Readiness }) {
  // Rien de noté : un score de zéro ferait croire à un mauvais résultat.
  if (data.answered_count === 0) {
    return (
      <Section title="Niveau atteint">
        <EmptyState label={`Aucune des ${data.total_count} dimensions n'est encore évaluée. Le niveau s'affichera dès la première note.`} />
      </Section>
    );
  }
  const average = (axis: string, value: number) =>
    data.dimensions.some((item) => item.axis === axis && item.is_answered) ? `${formatDecimal(value)} sur 5` : "À évaluer";
  return (
    <Section title="Niveau atteint">
      <Gauge value={data.global_score} segments={100 / LEVEL_SPAN} label={`Niveau ${data.level}, ${data.level_label.toLowerCase()}`} />
      <p className="muted gauge-note">{data.level_description}</p>
      <KeyValue label="Volet technique" value={average("technique", data.technical_average)} />
      <KeyValue label="Volet métier" value={average("metier", data.business_average)} />
      <KeyValue label="Dimensions évaluées" value={`${data.answered_count} sur ${data.total_count}`} />
      <details className="disclosure">
        <summary>Les niveaux de maturité</summary>
        <ol className="scale">
          {data.maturity_scale.map((level) => (
            <li key={level.level} aria-current={level.level === data.level ? "true" : undefined}>
              {level.level}. {level.label}
            </li>
          ))}
        </ol>
      </details>
    </Section>
  );
}

function Profile({ data }: { data: Readiness }) {
  const groups = [
    { code: "technique", title: "Volet technique" },
    { code: "metier", title: "Volet métier et organisation" },
  ];
  return (
    <ChartPanel
      title="Profil par dimension"
      note="Notes sur 5"
      legend={[
        { label: "Au-dessus du seuil", color: "var(--series-1)" },
        { label: "Sous le seuil", color: "var(--red)" },
        { label: `Seuil de mise en production : ${formatDecimal(data.blocking_threshold)}`, color: "var(--muted)", dashed: true },
      ]}
      table={{
        columns: ["Dimension", "Note sur 5", "Confiance"],
        rows: data.dimensions.map((item) => [
          item.dimension_label,
          item.is_answered ? formatDecimal(item.score) : "À évaluer",
          item.is_answered ? formatPercent(item.confidence * 100) : "",
        ]),
      }}
    >
      <div className="chart-pair">
        {groups.map((group) => (
          <div key={group.code}>
            <h3>{group.title}</h3>
            <DotProfile
              max={5}
              threshold={data.blocking_threshold}
              items={data.dimensions
                .filter((item) => item.axis === group.code)
                .map((item) => ({
                  key: item.dimension_code,
                  label: item.dimension_label,
                  value: item.is_answered ? item.score : null,
                }))}
            />
          </div>
        ))}
      </div>
    </ChartPanel>
  );
}

function Dimensions({ items }: { items: DimensionScore[] }) {
  return (
    <ul className="records">
      {items.map((item) => (
        <li key={item.dimension_code} className="record dimension">
          <span className="record-main">
            <strong>{item.dimension_label}</strong>
            <span>{item.evidence || (item.is_answered ? "Aucune preuve jointe" : "Pas encore évaluée")}</span>
          </span>
          <span className="record-progress">
            {item.is_answered ? (
              <>
                <span className={item.is_blocking ? "alert-text" : undefined}>
                  {formatDecimal(item.score)} sur 5{item.is_blocking && ", bloquant"}
                  {item.is_watch && ", à surveiller"}
                </span>
                <span className="muted">Confiance {formatPercent(item.confidence * 100)}</span>
              </>
            ) : (
              <span className="badge badge-amber">À instruire</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function Diagnostic() {
  const { can } = useAuth();
  const { data: assessments, isLoading: listing, error: listError } = useAssessments();
  const { data, isLoading, error } = useReadiness(Boolean(assessments?.length));
  const { data: sites } = useSites(can("site.read"));
  const createAssessment = useCreateAssessment();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);

  const campaign = assessments?.[0];
  const campaignName = campaign?.campaign ?? campaign?.name;
  // Sans droit de lecture sur les sites, on tait le nom plutôt que d'annoncer « Tous les sites ».
  const site = campaign?.site_id ? sites?.find((item) => item.id === campaign.site_id)?.name : "Tous les sites";
  const axis = (code: string) => data?.dimensions.filter((item) => item.axis === code) ?? [];

  return (
    <>
      <PageHeader
        title="Diagnostic de maturité"
        subtitle={campaign ? [site, campaignName].filter(Boolean).join(", ") : "Où en est votre organisation, et ce qui bloque"}
        actions={
          data && (
            <>
              {data.answered_count > 0 && (
                <button type="button" className="btn" onClick={() => exportCsv(data, campaignName ?? "campagne")}>
                  Exporter en CSV
                </button>
              )}
              {campaign && (
                <button type="button" className="btn btn-primary" onClick={() => setEditing(true)}>
                  {can("diagnostic.answer") ? "Compléter le diagnostic" : "Voir le questionnaire"}
                </button>
              )}
            </>
          )
        }
      />
      <Page>
        {(listing || isLoading) && <Loading />}
        {(listError ?? error) && <ErrorState error={listError ?? error} />}
        {assessments?.length === 0 && <FirstCampaign onCreate={() => setCreating(true)} />}
        {data && (
          <>
            <div className="split">
              <Profile data={data} />
              <Position data={data} />
            </div>

            {data.blocking_dimensions.length > 0 && (
              <Section
                title="À corriger avant toute mise en production"
                note={`${plural(data.blocking_dimensions.length, "dimension")} sous le seuil de ${formatDecimal(data.blocking_threshold)}`}
              >
                <Dimensions items={data.blocking_dimensions} />
              </Section>
            )}

            <div className="split split-even">
              <Section title="Preuves du volet technique">
                <Dimensions items={axis("technique")} />
              </Section>
              <Section title="Preuves du volet métier">
                <Dimensions items={axis("metier")} />
              </Section>
            </div>
          </>
        )}
      </Page>
      {creating && (
        <FormDialog
          title="Ouvrir une campagne"
          submitLabel="Ouvrir la campagne"
          fields={[
            { name: "name", label: "Nom", required: true, help: "Par exemple Diagnostic 2027" },
            ...(sites?.length
              ? [{ name: "site_id", label: "Site", type: "number" as const,
                  options: [{ value: "", label: "Tous les sites" }, ...sites.map((item) => ({ value: item.id, label: item.name }))] }]
              : []),
          ]}
          onSubmit={async (values) => {
            await createAssessment.mutateAsync(values);
            setEditing(true);
          }}
          onClose={() => setCreating(false)}
        />
      )}
      {editing && campaign && <DiagnosticDrawer assessmentId={campaign.id} onClose={() => setEditing(false)} />}
    </>
  );
}
