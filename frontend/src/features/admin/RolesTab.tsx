/** Rôles : ceux de la plateforme se consultent, ceux de l'organisation se composent. */
import { useState } from "react";
import type { FormEvent } from "react";

import type { RoleSummary } from "@/api/types";
import { DataTable } from "@/components/DataTable";
import type { Column } from "@/components/DataTable";
import { Dialog } from "@/components/Dialog";
import { ErrorState, Loading, Section } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { plural } from "@/lib/format";
import { useCreateRole, usePermissionCatalog, useRoles } from "./queries";
import { SCOPE_LABELS } from "./scope";

const COLUMNS: Column<RoleSummary>[] = [
  { key: "role", label: "Rôle", sort: (row) => row.label,
    render: (row) => (
      <>
        <strong>{row.label}</strong>
        <span>{row.description}</span>
      </>
    ) },
  { key: "perimetre", label: "Périmètre", sort: (row) => row.scope_level,
    render: (row) => SCOPE_LABELS[row.scope_level] ?? row.scope_level },
  { key: "permissions", label: "Permissions", numeric: true, first: "desc", sort: (row) => row.permission_codes.length,
    render: (row) => row.permission_codes.length },
  { key: "comptes", label: "Comptes", numeric: true, first: "desc", sort: (row) => row.user_count,
    render: (row) => row.user_count },
  { key: "origine", label: "Origine", render: (row) => (row.is_system || row.is_platform ? "Fourni" : "Créé ici") },
];

/** Permissions rangées par domaine, avec leur libellé et non leur code. */
function usePermissionGroups() {
  const { data } = usePermissionCatalog();
  const groups = new Map<string, { code: string; label: string }[]>();
  for (const permission of data ?? []) {
    const name = permission.group ?? "Autres";
    groups.set(name, [...(groups.get(name) ?? []), permission]);
  }
  return [...groups];
}

function RoleDetails({ role, onClose }: { role: RoleSummary; onClose: () => void }) {
  const groups = usePermissionGroups();
  return (
    <Dialog title={role.label} placement="right" wide onClose={onClose}>
      <p className="prose">{role.description}</p>
      {groups.map(([name, permissions]) => {
        const granted = permissions.filter((item) => role.permission_codes.includes(item.code));
        return (
          granted.length > 0 && (
            <section className="question-group" key={name}>
              <h3>{name}</h3>
              <ul className="bullets">
                {granted.map((item) => (
                  <li key={item.code}>{item.label}</li>
                ))}
              </ul>
            </section>
          )
        );
      })}
    </Dialog>
  );
}

function RoleForm({ onClose }: { onClose: () => void }) {
  const groups = usePermissionGroups();
  const create = useCreateRole();
  const [permissions, setPermissions] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    create.mutate({ ...values, permission_codes: permissions }, { onSuccess: onClose });
  }

  return (
    <Dialog
      title="Créer un rôle"
      placement="right"
      wide
      dirty={dirty}
      onClose={onClose}
      footer={(close) => (
        <>
          <span className="muted foot-note">{plural(permissions.length, "permission")}</span>
          <button type="button" className="btn" onClick={close}>
            Annuler
          </button>
          <button type="submit" form="role-form" className="btn btn-primary" disabled={create.isPending || !permissions.length}>
            {create.isPending ? "Création" : "Créer le rôle"}
          </button>
        </>
      )}
    >
      <form id="role-form" onSubmit={submit} onChange={() => setDirty(true)}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="role-label">Nom</label>
            <input id="role-label" name="label" className="input" required autoFocus />
          </div>
          <div className="field">
            <label htmlFor="role-code">Identifiant</label>
            <input
              id="role-code"
              name="code"
              className="input"
              required
              pattern="[a-z0-9_]+"
              aria-describedby="role-code-help"
            />
            <span className="help" id="role-code-help">
              Minuscules, chiffres et tirets bas, par exemple referent_qualite
            </span>
          </div>
          <div className="field">
            <label htmlFor="role-scope">Périmètre</label>
            <select id="role-scope" name="scope_level" className="select" defaultValue="department">
              {["organization", "site", "department", "own"].map((code) => (
                <option key={code} value={code}>
                  {SCOPE_LABELS[code]}
                </option>
              ))}
            </select>
          </div>
          <div className="field wide">
            <label htmlFor="role-description">Description (facultatif)</label>
            <textarea id="role-description" name="description" className="textarea textarea-short" />
          </div>
        </div>
        {groups.map(([name, items]) => (
          <fieldset className="checks" key={name}>
            <legend>{name}</legend>
            {items
              .filter((item) => item.code !== "platform.admin")
              .map((item) => (
                <label className="check" key={item.code}>
                  <input
                    type="checkbox"
                    checked={permissions.includes(item.code)}
                    onChange={(event) =>
                      setPermissions((current) =>
                        event.target.checked ? [...current, item.code] : current.filter((code) => code !== item.code),
                      )
                    }
                  />
                  <span>{item.label}</span>
                </label>
              ))}
          </fieldset>
        ))}
        {create.error && <ErrorState error={create.error} />}
      </form>
    </Dialog>
  );
}

export function RolesTab() {
  const { can } = useAuth();
  const { data, isLoading, error } = useRoles();
  const [open, setOpen] = useState<RoleSummary | "new" | null>(null);

  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} />;
  return (
    <Section
      title={plural(data?.length ?? 0, "rôle")}
      note="Les rôles fournis ne se modifient pas. Créez le vôtre pour des droits différents."
      action={
        can("role.manage") && (
          <button type="button" className="btn btn-primary" onClick={() => setOpen("new")}>
            Créer un rôle
          </button>
        )
      }
    >
      <DataTable label="Rôles" columns={COLUMNS} rows={data ?? []} defaultSort="role" onOpen={setOpen} empty="Aucun rôle." />
      {open === "new" && <RoleForm onClose={() => setOpen(null)} />}
      {open && open !== "new" && <RoleDetails role={open} onClose={() => setOpen(null)} />}
    </Section>
  );
}
