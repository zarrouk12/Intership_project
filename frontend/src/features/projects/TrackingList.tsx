/** Liste de suivi d'un projet : lecture pour tous, ajout et statut pour qui le pilote. */
import { useState } from "react";
import type { ReactNode } from "react";

import { FormDialog } from "@/components/FormDialog";
import type { Field } from "@/components/FormDialog";
import { EmptyState, ErrorState, Section } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { useSaveItem } from "./queries";
import type { Collection } from "./queries";

export function TrackingList<T extends { id: number; status: string }>({
  projectId,
  collection,
  title,
  addLabel,
  empty,
  items,
  fields,
  statuses,
  render,
  summary,
}: {
  projectId: number;
  collection: Collection;
  title: string;
  addLabel: string;
  empty: string;
  items: T[] | undefined;
  fields: Field[];
  statuses: Record<string, string>;
  render: (item: T) => { name: string; details: ReactNode };
  summary?: ReactNode;
}) {
  const { can } = useAuth();
  const [adding, setAdding] = useState(false);
  const save = useSaveItem(projectId, collection);
  const update = useSaveItem(projectId, collection);
  const editable = can("project.manage");

  return (
    <Section
      title={title}
      action={
        editable && (
          <button
            type="button"
            className="btn"
            onClick={() => setAdding(true)}
          >
            {addLabel}
          </button>
        )
      }
    >
      {summary}
      {update.error && <ErrorState error={update.error} />}
      {items?.length === 0 && <EmptyState label={empty} />}
      <ul className="records">
        {items?.map((item) => {
          const { name, details } = render(item);
          return (
            <li key={item.id} className="record">
              <span className="record-main">
                <strong>{name}</strong>
                <span>{details}</span>
              </span>
              {editable ? (
                <select
                  className="select select-inline"
                  aria-label={`Statut de « ${name} »`}
                  value={item.status}
                  disabled={update.isPending}
                  onChange={(event) => update.mutate({ id: item.id, status: event.target.value })}
                >
                  {Object.entries(statuses).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              ) : (
                <span>{statuses[item.status] ?? item.status}</span>
              )}
            </li>
          );
        })}
      </ul>

      {adding && (
        <FormDialog
          title={addLabel}
          fields={fields}
          onSubmit={(values) => save.mutateAsync(values)}
          onClose={() => setAdding(false)}
        />
      )}
    </Section>
  );
}
