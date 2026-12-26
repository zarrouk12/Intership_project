/** Saisie courte dans une boîte de dialogue : les champs sont décrits, pas dessinés. */
import { useState } from "react";
import type { FormEvent } from "react";

import { Dialog } from "./Dialog";
import { ErrorState } from "./ui";

export interface Field {
  name: string;
  label: string;
  type?: "text" | "date" | "number" | "checkbox";
  options?: { value: string | number; label: string }[];
  required?: boolean;
  min?: number;
  max?: number;
  help?: string;
  initial?: string | number;
}

export function FormDialog({
  title,
  submitLabel = "Ajouter",
  fields,
  onSubmit,
  onClose,
}: {
  title: string;
  submitLabel?: string;
  fields: Field[];
  /** Reçoit les seuls champs renseignés, nombres et cases déjà convertis. */
  onSubmit: (values: Record<string, unknown>) => Promise<unknown>;
  onClose: () => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values: Record<string, unknown> = {};
    for (const field of fields) {
      const value = data.get(field.name);
      if (field.type === "checkbox") values[field.name] = value !== null;
      else if (typeof value === "string" && value.trim()) {
        values[field.name] = field.type === "number" ? Number(value) : value.trim();
      }
    }
    setPending(true);
    setError(null);
    try {
      await onSubmit(values);
      onClose();
    } catch (failure) {
      setError(failure);
      setPending(false);
    }
  }

  return (
    <Dialog
      title={title}
      onClose={onClose}
      dirty={dirty}
      footer={(close) => (
        <>
          <button type="button" className="btn" onClick={close}>
            Annuler
          </button>
          <button type="submit" form="form-dialog" className="btn btn-primary" disabled={pending}>
            {pending ? "Enregistrement" : submitLabel}
          </button>
        </>
      )}
    >
      <form id="form-dialog" onSubmit={submit} onChange={() => setDirty(true)}>
        {fields.map((field, index) => {
          const id = `field-${field.name}`;
          if (field.type === "checkbox") {
            return (
              <label className="check" key={field.name}>
                <input type="checkbox" name={field.name} />
                <span>{field.label}</span>
              </label>
            );
          }
          return (
            <div className="field" key={field.name}>
              <label htmlFor={id}>
                {field.label}
                {!field.required && !field.options && <span className="muted"> (facultatif)</span>}
              </label>
              {field.options ? (
                <select id={id} name={field.name} className="select" defaultValue={field.initial}>
                  {field.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  name={field.name}
                  className="input"
                  type={field.type ?? "text"}
                  required={field.required}
                  min={field.min}
                  max={field.max}
                  defaultValue={field.initial}
                  aria-describedby={field.help ? `${id}-help` : undefined}
                  autoFocus={index === 0}
                />
              )}
              {field.help && (
                <span className="help" id={`${id}-help`}>
                  {field.help}
                </span>
              )}
            </div>
          );
        })}
        {error != null && <ErrorState error={error} />}
      </form>
    </Dialog>
  );
}
