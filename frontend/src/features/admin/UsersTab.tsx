/** Comptes de l'organisation : identité, rôles et périmètre. */
import { useState } from "react";
import type { FormEvent } from "react";

import type { UserSummary } from "@/api/types";
import { DataTable } from "@/components/DataTable";
import type { Column } from "@/components/DataTable";
import { Dialog } from "@/components/Dialog";
import { Filters, distinct, matches } from "@/components/Filters";
import { ErrorState, Loading, Section } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { formatDate, plural } from "@/lib/format";
import { useUrlState } from "@/lib/useUrlState";
import { useCreateUser, useDepartments, useRoles, useSites, useUpdateUser, useUsers } from "./queries";
import { SCOPE_LABELS } from "./scope";

const COLUMNS: Column<UserSummary>[] = [
  { key: "nom", label: "Utilisateur", sort: (row) => row.full_name,
    render: (row) => (
      <>
        <strong>{row.full_name}</strong>
        <span>{row.email}</span>
      </>
    ) },
  { key: "role", label: "Rôle", sort: (row) => row.role_labels[0],
    render: (row) => row.role_labels.join(", ") || <span className="muted">Aucun</span> },
  { key: "perimetre", label: "Périmètre", sort: (row) => row.scope_level,
    render: (row) =>
      row.scope_level === "department" || row.scope_level === "own"
        ? row.department_names.join(", ") || "Aucun département"
        : (SCOPE_LABELS[row.scope_level] ?? row.scope_level) },
  { key: "connexion", label: "Dernière connexion", first: "desc", sort: (row) => row.last_login_at,
    render: (row) => (row.last_login_at ? formatDate(row.last_login_at) : <span className="muted">Jamais</span>) },
  { key: "etat", label: "État", sort: (row) => (row.is_active ? "actif" : "désactivé"),
    render: (row) => (row.is_active ? "Actif" : <span className="muted">Désactivé</span>) },
];

/** Cases à cocher d'une même liste ; renvoie la sélection complète. */
function Choices<T extends string | number>({
  legend,
  help,
  options,
  selected,
  disabled = false,
  onChange,
}: {
  legend: string;
  help?: string;
  options: { value: T; label: string; detail?: string }[];
  selected: T[];
  disabled?: boolean;
  onChange: (selected: T[]) => void;
}) {
  return (
    <fieldset className="checks" disabled={disabled}>
      <legend>{legend}</legend>
      {help && <p className="muted">{help}</p>}
      {options.map((option) => (
        <label className="check" key={option.value}>
          <input
            type="checkbox"
            checked={selected.includes(option.value)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...selected, option.value]
                  : selected.filter((value) => value !== option.value),
              )
            }
          />
          <span>
            {option.label}
            {option.detail && <span className="help">{option.detail}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function UserDialog({ account, onClose }: { account: UserSummary | null; onClose: () => void }) {
  const { can, user: me } = useAuth();
  const { data: allRoles } = useRoles(can("role.read"));
  // Le rôle de plateforme ne s'attribue que depuis la plateforme ; le backend le refuse aussi.
  const roles = allRoles?.filter(
    (role) => !role.is_platform || can("platform.admin") || account?.role_codes.includes(role.code),
  );
  const { data: departments } = useDepartments(can("department.read"));
  const { data: sites } = useSites(can("site.read"));
  const create = useCreateUser();
  const update = useUpdateUser();
  const { isPending, error } = account ? update : create;

  const initial = {
    email: account?.email ?? "",
    full_name: account?.full_name ?? "",
    job_title: account?.job_title ?? "",
    password: "",
    is_active: account?.is_active ?? true,
    role_codes: account?.role_codes ?? [],
    department_names: account?.department_names ?? [],
    site_names: account?.site_names ?? [],
  };
  const [form, setForm] = useState(initial);
  const set = (changes: Partial<typeof form>) => setForm((current) => ({ ...current, ...changes }));
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const isSelf = account !== null && account.id === me?.id;

  function submit(event: FormEvent) {
    event.preventDefault();
    const ids = (items: { id: number; name: string }[] | undefined, names: string[]) =>
      (items ?? []).filter((item) => names.includes(item.name)).map((item) => item.id);
    const departmentIds = ids(departments, form.department_names);
    const shared = {
      full_name: form.full_name.trim(),
      job_title: form.job_title.trim() || null,
      department_ids: departmentIds,
      site_ids: ids(sites, form.site_names),
    };
    if (account) {
      update.mutate(
        {
          id: account.id,
          ...shared,
          // Ses propres rôles et son propre accès ne se modifient pas soi-même.
          ...(isSelf ? {} : { role_codes: form.role_codes, is_active: form.is_active }),
          ...(form.password ? { password: form.password } : {}),
        },
        { onSuccess: onClose },
      );
    } else {
      create.mutate(
        {
          ...shared,
          email: form.email.trim(),
          password: form.password,
          role_codes: form.role_codes,
          department_id: departmentIds[0] ?? null,
        },
        { onSuccess: onClose },
      );
    }
  }

  const text = (name: "email" | "full_name" | "job_title" | "password", label: string, type = "text", required = true) => (
    <div className="field">
      <label htmlFor={`user-${name}`}>{label}</label>
      <input
        id={`user-${name}`}
        className="input"
        type={type}
        required={required}
        minLength={type === "password" ? 8 : undefined}
        autoComplete={type === "password" ? "new-password" : "off"}
        value={form[name]}
        onChange={(event) => set({ [name]: event.target.value })}
      />
      {type === "password" && (
        <span className="help">
          {account ? "Laissez vide pour le conserver. Le changer ferme ses sessions ouvertes." : "Huit caractères au moins"}
        </span>
      )}
    </div>
  );

  return (
    <Dialog
      title={account ? account.full_name : "Ajouter un utilisateur"}
      placement="right"
      wide
      dirty={dirty}
      onClose={onClose}
      footer={(close) => (
        <>
          <button type="button" className="btn" onClick={close}>
            Annuler
          </button>
          <button type="submit" form="user-form" className="btn btn-primary" disabled={isPending || !dirty}>
            {isPending ? "Enregistrement" : account ? "Enregistrer" : "Créer le compte"}
          </button>
        </>
      )}
    >
      <form id="user-form" onSubmit={submit}>
        {account && <p className="muted">{account.email}</p>}
        <div className="form-grid">
          {!account && text("email", "Adresse e-mail", "email")}
          {text("full_name", "Nom complet")}
          {text("job_title", "Fonction (facultatif)", "text", false)}
          {text("password", account ? "Nouveau mot de passe" : "Mot de passe", "password", !account)}
        </div>
        {account && can("user.disable") && !isSelf && (
          <label className="check">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(event) => set({ is_active: event.target.checked })}
            />
            <span>
              Compte actif
              <span className="help">Le désactiver ferme aussitôt ses sessions.</span>
            </span>
          </label>
        )}
        <Choices
          legend="Rôles"
          help={isSelf ? "Vous ne pouvez pas modifier vos propres rôles." : undefined}
          disabled={isSelf}
          options={(roles ?? []).map((role) => ({
            value: role.code,
            label: role.label,
            detail: `Périmètre : ${(SCOPE_LABELS[role.scope_level] ?? role.scope_level).toLowerCase()}`,
          }))}
          selected={form.role_codes}
          onChange={(role_codes) => set({ role_codes })}
        />
        <Choices
          legend="Départements"
          help="Un rôle de département ne voit et ne modifie que ceux-ci."
          options={(departments ?? []).map((item) => ({ value: item.name, label: item.name }))}
          selected={form.department_names}
          onChange={(department_names) => set({ department_names })}
        />
        <Choices
          legend="Sites"
          options={(sites ?? []).map((item) => ({ value: item.name, label: item.name }))}
          selected={form.site_names}
          onChange={(site_names) => set({ site_names })}
        />
        {error && <ErrorState error={error} />}
      </form>
    </Dialog>
  );
}

export function UsersTab() {
  const { can } = useAuth();
  const { read } = useUrlState();
  const { data, isLoading, error } = useUsers();
  const [open, setOpen] = useState<UserSummary | "new" | null>(null);

  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} />;

  const rows = (data ?? []).filter(
    (row) =>
      matches(read("q"), row.full_name, row.email) &&
      (!read("role") || row.role_labels.includes(read("role"))),
  );
  return (
    <Section
      title={plural(rows.length, "compte")}
      action={
        can("user.create") && (
          <button type="button" className="btn btn-primary" onClick={() => setOpen("new")}>
            Ajouter un utilisateur
          </button>
        )
      }
    >
      <Filters
        search="Nom ou e-mail"
        selects={[{ key: "role", label: "Rôle", all: "Tous", choices: distinct((data ?? []).flatMap((row) => row.role_labels)) }]}
      />
      <DataTable
        label="Comptes utilisateurs"
        columns={COLUMNS}
        rows={rows}
        defaultSort="nom"
        onOpen={can("user.update") ? setOpen : undefined}
        empty="Aucun compte ne correspond à cette recherche."
      />
      {open && <UserDialog account={open === "new" ? null : open} onClose={() => setOpen(null)} />}
    </Section>
  );
}
