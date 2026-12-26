/** Identité de l'organisation, sites et départements. */
import { useState } from "react";

import { FormDialog } from "@/components/FormDialog";
import type { Field } from "@/components/FormDialog";
import { EmptyState, ErrorState, Loading, Section } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { plural } from "@/lib/format";
import { useCreateDepartment, useCreateSite, useDepartments, useOrganization, useSites } from "./queries";

const FAMILIES = [
  { value: "production", label: "Production" },
  { value: "qualite", label: "Qualité" },
  { value: "r_and_d", label: "R&D" },
  { value: "supply_chain", label: "Supply chain" },
  { value: "commercial", label: "Commercial" },
  { value: "affaires_reglementaires", label: "Affaires réglementaires" },
  { value: "support", label: "Fonctions support" },
];
const familyLabel = (code?: string | null) => FAMILIES.find((item) => item.value === code)?.label ?? code;

const CODE: Field = { name: "code", label: "Code", required: true, help: "Trois lettres suffisent, par exemple TUN" };
const upper = (values: Record<string, unknown>) => ({ ...values, code: String(values.code).toUpperCase() });

export function OrganisationTab() {
  const { can } = useAuth();
  const { data: organization, isLoading, error } = useOrganization();
  const { data: sites } = useSites(can("site.read"));
  const { data: departments } = useDepartments(can("department.read"));
  const createSite = useCreateSite();
  const createDepartment = useCreateDepartment();
  const [adding, setAdding] = useState<"site" | "department" | null>(null);

  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} />;

  const rows = (items: { id: number; name: string; details: (string | null | undefined)[]; side?: string | null }[]) =>
    items.length ? (
      <ul className="records">
        {items.map((item) => (
          <li key={item.id} className="record">
            <span className="record-main">
              <strong>{item.name}</strong>
              <span>{item.details.filter(Boolean).join(", ")}</span>
            </span>
            <span className="muted">{item.side}</span>
          </li>
        ))}
      </ul>
    ) : (
      <EmptyState label="Rien de déclaré pour l'instant." />
    );

  return (
    <>
      <p className="prose tab-intro">
        {organization?.description ??
          [organization?.industry, organization?.country].filter(Boolean).join(", ")}
      </p>
      <div className="split split-even">
        <Section
          title={plural(departments?.length ?? 0, "département")}
          action={
            can("department.manage") && (
              <button type="button" className="btn" onClick={() => setAdding("department")}>
                Ajouter un département
              </button>
            )
          }
        >
          {rows(
            (departments ?? []).map((item) => ({
              id: item.id,
              name: item.name,
              details: [familyLabel(item.family), item.head_name && `dirigé par ${item.head_name}`],
              side: item.code,
            })),
          )}
        </Section>
        <Section
          title={plural(sites?.length ?? 0, "site")}
          action={
            can("site.manage") && (
              <button type="button" className="btn" onClick={() => setAdding("site")}>
                Ajouter un site
              </button>
            )
          }
        >
          {rows(
            (sites ?? []).map((item) => ({
              id: item.id,
              name: item.name,
              details: [item.city, item.site_type],
              side: item.code,
            })),
          )}
        </Section>
      </div>

      {adding === "site" && (
        <FormDialog
          title="Ajouter un site"
          fields={[
            { name: "name", label: "Nom", required: true },
            CODE,
            { name: "city", label: "Ville" },
            { name: "site_type", label: "Type", help: "Par exemple production, R&D ou siège" },
          ]}
          onSubmit={(values) => createSite.mutateAsync(upper(values))}
          onClose={() => setAdding(null)}
        />
      )}
      {adding === "department" && (
        <FormDialog
          title="Ajouter un département"
          fields={[
            { name: "name", label: "Nom", required: true },
            CODE,
            { name: "family", label: "Métier", options: FAMILIES,
              help: "Il détermine les questions propres au département lors d'un dépôt." },
            { name: "site_id", label: "Site", type: "number",
              options: [{ value: "", label: "Aucun" }, ...(sites ?? []).map((item) => ({ value: item.id, label: item.name }))] },
          ]}
          onSubmit={(values) => createDepartment.mutateAsync(upper(values))}
          onClose={() => setAdding(null)}
        />
      )}
    </>
  );
}
