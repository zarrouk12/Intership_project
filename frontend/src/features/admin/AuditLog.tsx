/** Journal d'audit : qui a changé quoi, quand, et la valeur d'avant. */
import { Page, PageHeader } from "@/app/Layout";
import { DataTable } from "@/components/DataTable";
import type { Column } from "@/components/DataTable";
import { Filters, matches } from "@/components/Filters";
import { ErrorState, Loading } from "@/components/ui";
import { PHASE_LABELS, STATUS_LABELS } from "@/lib/format";
import { useUrlState } from "@/lib/useUrlState";
import { useAuditLog } from "./queries";

type Entry = NonNullable<ReturnType<typeof useAuditLog>["data"]>[number];

/** Au-delà, l'API pagine : l'écran annonce qu'il ne montre que les plus récentes. */
const LIMIT = 500;

const ACTION_LABELS: Record<string, string> = {
  create: "Création",
  update: "Modification",
  delete: "Suppression",
  login: "Connexion",
  password_change: "Changement de mot de passe",
  password_reset: "Mot de passe réinitialisé",
  approve: "Décision du comité",
  submit: "Soumission",
  login_failed: "Échec de connexion",
  logout: "Déconnexion",
  gate: "Passage de gate",
  generate: "Génération",
  prioritize: "Priorisation",
  qualify: "Qualification",
  measure: "Mesure",
};

const ENTITY_LABELS: Record<string, string> = {
  app_user: "Utilisateur",
  role: "Rôle",
  site: "Site",
  department: "Département",
  organization: "Organisation",
  opportunity: "Opportunité",
  project: "Projet",
  stage: "Phase",
  document: "Fiche projet",
  risk: "Risque",
  cost: "Coût",
  benefit: "Bénéfice",
  kpi: "KPI",
  datasource: "Source de données",
  application: "Application",
  process: "Processus",
  dependency: "Dépendance",
  assessment: "Diagnostic",
  assessment_response: "Réponse de diagnostic",
  ai_recommendation: "Recommandation",
};

const FIELD_LABELS: Record<string, string> = {
  title: "Titre",
  name: "Nom",
  label: "Libellé",
  status: "Statut",
  phase: "Phase",
  decision: "Décision",
  comment: "Commentaire",
  project: "Projet",
  code: "Code",
  email: "E-mail",
  roles: "Rôles",
  role_codes: "Rôles",
  is_active: "Actif",
  priority_score: "Score",
  priority_rank: "Rang",
  progress: "Avancement",
  current_version: "Version",
  weights: "Critères",
  score: "Note",
  confidence: "Confiance",
  evidence: "Preuve",
  department_id: "Département",
  expected_benefit_eur: "Bénéfice annuel",
};

/** Colonnes de la base sans intérêt pour qui relit le journal. */
const TECHNICAL = /^(id|organization_id|created_at|updated_at)$/;

const isEmpty = (value: unknown): value is null | undefined | "" | [] =>
  value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length);

function show(value: unknown): string {
  if (isEmpty(value)) return "vide";
  if (typeof value === "boolean") return value ? "oui" : "non";
  if (Array.isArray(value)) return value.map(show).join(", ");
  if (typeof value === "object") {
    return Object.entries(value)
      .map(([key, item]) => `${FIELD_LABELS[key] ?? key} ${show(item)}`)
      .join(", ");
  }
  return STATUS_LABELS[String(value)] ?? PHASE_LABELS[String(value)] ?? String(value);
}

function Changes({ entry }: { entry: Entry }) {
  const before = entry.old_value ?? {};
  const after = entry.new_value ?? {};
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (field) => !TECHNICAL.test(field) && !(isEmpty(before[field]) && isEmpty(after[field])),
  );
  if (!fields.length) return null;
  const line = (field: string) => (
    <li key={field}>
      <span className="muted">{FIELD_LABELS[field] ?? field} : </span>
      {field in before && field in after ? (
        <>
          <del>{show(before[field])}</del>
          <span className="visually-hidden"> devient</span> <ins>{show(after[field])}</ins>
        </>
      ) : (
        show(after[field] ?? before[field])
      )}
    </li>
  );
  return (
    <>
      <ul className="changes">{fields.slice(0, 3).map(line)}</ul>
      {fields.length > 3 && (
        <details className="changes">
          <summary>{fields.length - 3} de plus</summary>
          <ul>{fields.slice(3).map(line)}</ul>
        </details>
      )}
    </>
  );
}

const COLUMNS: Column<Entry>[] = [
  { key: "action", label: "Action",
    render: (row) => (
      <>
        <strong>{ACTION_LABELS[row.action] ?? row.action}</strong>
        <span>
          {ENTITY_LABELS[row.entity_type] ?? row.entity_type}
          {row.entity_label && ` : ${row.entity_label}`}
        </span>
      </>
    ) },
  { key: "changement", label: "Changement", render: (row) => <Changes entry={row} /> },
  { key: "auteur", label: "Auteur", sort: (row) => row.user_email, render: (row) => row.user_email ?? "Système" },
  { key: "date", label: "Date", first: "desc", sort: (row) => row.created_at,
    render: (row) => (
      <time className="nowrap" dateTime={row.created_at}>
        {new Date(row.created_at).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}
      </time>
    ) },
];

export default function AuditLog() {
  const { read } = useUrlState();
  const { data, isLoading, error } = useAuditLog(true, LIMIT);

  const rows = (data ?? []).filter(
    (row) =>
      matches(read("q"), row.user_email, row.entity_label) &&
      (!read("action") || row.action === read("action")) &&
      (!read("objet") || row.entity_type === read("objet")),
  );
  const choices = (values: string[], labels: Record<string, string>) =>
    [...new Set(values)]
      .map((value) => ({ value, label: labels[value] ?? value }))
      .sort((a, b) => a.label.localeCompare(b.label, "fr"));

  return (
    <>
      <PageHeader
        title="Journal d'audit"
        subtitle={
          data?.length === LIMIT
            ? `Les ${LIMIT} dernières entrées. Aucune ne peut être modifiée ni supprimée.`
            : "Aucune entrée ne peut être modifiée ni supprimée"
        }
      />
      <Page>
        <Filters
          search="Auteur ou objet"
          selects={[
            { key: "action", label: "Action", all: "Toutes", choices: choices((data ?? []).map((row) => row.action), ACTION_LABELS) },
            { key: "objet", label: "Objet", all: "Tous", choices: choices((data ?? []).map((row) => row.entity_type), ENTITY_LABELS) },
          ]}
        />
        {isLoading && <Loading />}
        {error && <ErrorState error={error} />}
        {data && (
          <DataTable
            label="Entrées du journal"
            columns={COLUMNS}
            rows={rows}
            defaultSort="date"
            empty="Aucune entrée ne correspond à ces filtres."
          />
        )}
      </Page>
    </>
  );
}
