/**
 * Existant : processus, applications et données sur lesquels un projet IA s'appuie.
 *
 * Le DSI tient les applications, le Data Office les sources de données : chaque rubrique
 * n'ouvre l'ajout qu'à la permission correspondante.
 */
import { useState } from "react";
import type { ReactNode } from "react";

import { Page, PageHeader } from "@/app/Layout";
import { DataTable } from "@/components/DataTable";
import type { Column } from "@/components/DataTable";
import { FormDialog } from "@/components/FormDialog";
import type { Field } from "@/components/FormDialog";
import { CellMeter, ErrorState, Loading, Section, Tabs } from "@/components/ui";
import { useDepartments } from "@/features/admin/queries";
import { useAuth } from "@/features/auth/auth";
import { formatNumber, plural } from "@/lib/format";
import { useAddToInventory, useInventory } from "./queries";
import type { Application, DataSource, Process } from "./queries";

const NONE = <span className="muted">Non renseigné</span>;

const KINDS: Record<string, string> = {
  structuree: "Structurée",
  texte: "Texte",
  image: "Image",
  serie_temporelle: "Série temporelle",
};

const grade = (value: number) => (
  <CellMeter ratio={value / 5}>
    <span className={value < 2 ? "alert-text" : undefined}>{value} sur 5</span>
  </CellMeter>
);

function Inventory<T extends { id: number; name: string }>({
  kind,
  noun,
  columns,
  add,
}: {
  kind: "processes" | "applications" | "datasources";
  noun: [string, string];
  columns: Column<T>[];
  add?: ReactNode;
}) {
  const { data, isLoading, error } = useInventory<T>(kind);
  return (
    <Section title={data ? plural(data.length, ...noun) : ""} action={add}>
      {isLoading && <Loading />}
      {error && <ErrorState error={error} />}
      {data && (
        <DataTable label={noun[1]} columns={columns} rows={data} defaultSort="nom" empty="Rien de recensé pour l'instant." />
      )}
    </Section>
  );
}

function AddButton({ kind, label, fields }: { kind: "applications" | "datasources"; label: string; fields: Field[] }) {
  const [open, setOpen] = useState(false);
  const add = useAddToInventory(kind);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && (
        <FormDialog title={label} fields={fields} onSubmit={(values) => add.mutateAsync(values)} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

const APPLICATIONS: Column<Application>[] = [
  { key: "nom", label: "Application", sort: (row) => row.name,
    render: (row) => (
      <>
        <strong>{row.name}</strong>
        <span>{row.vendor ?? "Éditeur non renseigné"}</span>
      </>
    ) },
  { key: "categorie", label: "Catégorie", sort: (row) => row.category, render: (row) => row.category ?? NONE },
  { key: "criticite", label: "Criticité", sort: (row) => row.criticality,
    render: (row) => (row.criticality ? <span className="capitalize">{row.criticality}</span> : NONE) },
  { key: "api", label: "API", render: (row) => (row.has_api ? "Oui" : <span className="muted">Non</span>) },
  { key: "gxp", label: "Validée GxP", render: (row) => (row.validated_gxp ? "Oui" : <span className="muted">Non</span>) },
];

const DATA_SOURCES: Column<DataSource>[] = [
  { key: "nom", label: "Source", sort: (row) => row.name,
    render: (row) => (
      <>
        <strong>{row.name}</strong>
        {row.personal_data && <span>Contient des données personnelles</span>}
      </>
    ) },
  { key: "nature", label: "Nature", sort: (row) => row.kind,
    render: (row) => KINDS[row.kind ?? ""] ?? row.kind ?? NONE },
  { key: "qualite", label: "Qualité", numeric: true, first: "desc", sort: (row) => row.quality_score,
    render: (row) => grade(row.quality_score) },
  { key: "historique", label: "Historique", numeric: true, first: "desc", sort: (row) => row.history_months,
    render: (row) => (row.history_months ? `${row.history_months} mois` : NONE) },
  { key: "volume", label: "Volume", wide: true, render: (row) => row.volume ?? NONE },
  { key: "verite", label: "Vérité terrain",
    render: (row) => (row.has_ground_truth ? "Disponible" : <span className="muted">Absente</span>) },
  { key: "responsable", label: "Responsable", sort: (row) => row.owner, render: (row) => row.owner ?? "À désigner" },
];

export default function Architecture() {
  const { can } = useAuth();
  const { data: departments } = useDepartments(can("department.read"));
  const names = new Map(departments?.map((item) => [item.id, item.name]));

  const processes: Column<Process>[] = [
    { key: "nom", label: "Processus", sort: (row) => row.name,
      render: (row) => (
        <>
          <strong>{row.name}</strong>
          <span>{names.get(row.department_id ?? 0) ?? row.code}</span>
        </>
      ) },
    { key: "maturite", label: "Maturité", numeric: true, first: "desc", sort: (row) => row.maturity,
      render: (row) => grade(row.maturity) },
    { key: "volume", label: "Volume par mois", numeric: true, first: "desc", sort: (row) => row.volume_per_month,
      render: (row) => (row.volume_per_month ? formatNumber(row.volume_per_month) : NONE) },
    { key: "effort", label: "Effort manuel", numeric: true, first: "desc", sort: (row) => row.manual_effort_days,
      render: (row) => (row.manual_effort_days ? plural(row.manual_effort_days, "jour") : NONE) },
    { key: "gxp", label: "Périmètre GxP", render: (row) => (row.is_gxp ? "Oui" : <span className="muted">Non</span>) },
  ];

  return (
    <>
      <PageHeader title="Architecture et données" subtitle="L'existant sur lequel les projets s'appuient" />
      <Page>
        <Tabs
          tabs={[
            ...(can("architecture.read")
              ? [
                  { key: "processus", label: "Processus",
                    content: <Inventory kind="processes" noun={["processus", "processus"]} columns={processes} /> },
                  { key: "applications", label: "Applications",
                    content: (
                      <Inventory
                        kind="applications"
                        noun={["application", "applications"]}
                        columns={APPLICATIONS}
                        add={
                          can("architecture.manage") && (
                            <AddButton
                              kind="applications"
                              label="Ajouter une application"
                              fields={[
                                { name: "name", label: "Nom", required: true },
                                { name: "vendor", label: "Éditeur" },
                                { name: "category", label: "Catégorie", help: "Par exemple ERP, LIMS, MES ou QMS" },
                                { name: "has_api", label: "Expose une API d'intégration", type: "checkbox" },
                              ]}
                            />
                          )
                        }
                      />
                    ) },
                ]
              : []),
            ...(can("data.read")
              ? [
                  { key: "donnees", label: "Sources de données",
                    content: (
                      <Inventory
                        kind="datasources"
                        noun={["source de données", "sources de données"]}
                        columns={DATA_SOURCES}
                        add={
                          can("data.manage") && (
                            <AddButton
                              kind="datasources"
                              label="Ajouter une source"
                              fields={[
                                { name: "name", label: "Nom", required: true },
                                { name: "kind", label: "Nature",
                                  options: Object.entries(KINDS).map(([value, label]) => ({ value, label })) },
                                { name: "quality_score", label: "Qualité estimée", type: "number", required: true,
                                  min: 0, max: 5, initial: 3, help: "De 0 à 5" },
                                { name: "owner", label: "Responsable" },
                                { name: "has_ground_truth", label: "Vérité terrain exploitable", type: "checkbox" },
                              ]}
                            />
                          )
                        }
                      />
                    ) },
                ]
              : []),
          ]}
        />
      </Page>
    </>
  );
}
