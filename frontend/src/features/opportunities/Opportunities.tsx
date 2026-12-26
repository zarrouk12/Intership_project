/** Besoins déposés par les départements, du plus récent au plus ancien. */
import { Link } from "react-router-dom";

import type { Opportunity } from "@/api/types";
import { Page, PageHeader } from "@/app/Layout";
import { DataTable } from "@/components/DataTable";
import type { Column } from "@/components/DataTable";
import { Filters, distinct, matches } from "@/components/Filters";
import { IconPlus } from "@/components/Icons";
import { ErrorState, Loading, Status } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { PHASE_LABELS, formatEuro, plural } from "@/lib/format";
import { useUrlState } from "@/lib/useUrlState";
import { useDuplicates, useOpportunities, useReference } from "./queries";

const COLUMNS: Column<Opportunity>[] = [
  { key: "titre", label: "Opportunité", sort: (row) => row.title,
    render: (row) => (
      <>
        <strong>{row.title}</strong>
        <span>{row.department_name ?? "Sans département"}</span>
      </>
    ) },
  { key: "code", label: "Code", first: "desc", sort: (row) => row.code,
    render: (row) => <span className="nowrap">{row.code}</span> },
  { key: "type", label: "Solution recommandée", wide: true, sort: (row) => row.recommendation?.ai_type_label,
    render: (row) => row.recommendation?.ai_type_label ?? "Non qualifiée" },
  { key: "phase", label: "Phase", render: (row) => PHASE_LABELS[row.phase] ?? row.phase },
  { key: "benefice", label: "Bénéfice annuel", numeric: true, first: "desc",
    sort: (row) => row.expected_benefit_eur, render: (row) => formatEuro(row.expected_benefit_eur) },
  { key: "score", label: "Score", numeric: true, first: "desc", sort: (row) => row.priority_score,
    render: (row) => <strong>{Math.round(row.priority_score)}</strong> },
  { key: "statut", label: "Statut", sort: (row) => row.status, render: (row) => <Status code={row.status} /> },
];

/** Rapprochements proposés par le croisement interservices. */
function Duplicates() {
  const { can } = useAuth();
  const { data } = useDuplicates(0.3, can("architecture.read"));
  const pairs = data?.filter((pair) => pair.verdict === "doublon_probable") ?? [];
  if (!pairs.length) return null;
  return (
    <details className="notice-box">
      <summary>{plural(pairs.length, "doublon probable", "doublons probables")} à rapprocher</summary>
      <ul>
        {pairs.map((pair) => (
          <li key={`${pair.source_id}-${pair.target_id}`}>
            <Link className="link" to={`/fiches/${pair.source_id}`}>
              {pair.source_title}
            </Link>{" "}
            et{" "}
            <Link className="link" to={`/fiches/${pair.target_id}`}>
              {pair.target_title}
            </Link>
            {pair.shared_terms.length > 0 && (
              <span className="muted">. Termes communs : {pair.shared_terms.slice(0, 4).join(", ")}</span>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function Opportunities() {
  const { can, isOrganizationWide, user } = useAuth();
  const { read } = useUrlState();
  const { data, isLoading, error } = useOpportunities();
  const { data: reference } = useReference();

  const rows = (data ?? []).filter(
    (row) =>
      matches(read("q"), row.title, row.code, row.summary) &&
      (!read("departement") || row.department_name === read("departement")) &&
      (!read("statut") || row.status === read("statut")),
  );
  const departments = distinct((data ?? []).map((row) => row.department_name));
  const scope = isOrganizationWide ? null : user?.departments.map((item) => item.name).join(", ");

  return (
    <>
      <PageHeader
        title="Opportunités"
        subtitle={data && [plural(rows.length, "besoin recensé", "besoins recensés"), scope].filter(Boolean).join(", ")}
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
        <Duplicates />
        <Filters
          search="Titre, code ou résumé"
          selects={[
            ...(departments.length > 1
              ? [{ key: "departement", label: "Département", all: "Tous", choices: departments }]
              : []),
            { key: "statut", label: "Statut", all: "Tous",
              choices: (reference?.statuses ?? []).map((item) => ({ value: item.code, label: item.label })) },
          ]}
        />
        {isLoading && <Loading />}
        {error && <ErrorState error={error} />}
        {data && (
          <DataTable
            label="Opportunités"
            columns={COLUMNS}
            rows={rows}
            defaultSort="code"
            href={(row) => `/fiches/${row.id}`}
            empty={data.length ? "Aucune opportunité ne correspond à ces filtres." : "Aucune opportunité déposée pour l'instant."}
          />
        )}
      </Page>
    </>
  );
}
