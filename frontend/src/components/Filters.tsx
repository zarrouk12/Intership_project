/** Barre de filtres : chaque choix s'écrit dans l'URL et ramène à la première page. */
import { useId } from "react";

import { useUrlState } from "@/lib/useUrlState";

export interface Choice {
  value: string;
  label: string;
}

export function Filters({
  search,
  selects,
}: {
  /** Texte d'aide du champ de recherche ; absent, il n'y a pas de recherche. */
  search?: string;
  selects: { key: string; label: string; all: string; choices: Choice[] }[];
}) {
  const id = useId();
  const { read, write } = useUrlState();
  const keys = [...selects.map((item) => item.key), ...(search ? ["q"] : [])];
  const active = keys.some((key) => read(key));

  return (
    <div className="filters" role="search">
      {search && (
        <div className="field grow">
          <label htmlFor={`${id}-q`}>Recherche</label>
          <input
            id={`${id}-q`}
            className="input"
            type="search"
            placeholder={search}
            value={read("q")}
            onChange={(event) => write({ q: event.target.value, page: null })}
          />
        </div>
      )}
      {selects.map((item) => (
        <div className="field" key={item.key}>
          <label htmlFor={`${id}-${item.key}`}>{item.label}</label>
          <select
            id={`${id}-${item.key}`}
            className="select"
            value={read(item.key)}
            onChange={(event) => write({ [item.key]: event.target.value, page: null })}
          >
            <option value="">{item.all}</option>
            {item.choices.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
        </div>
      ))}
      {active && (
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => write({ ...Object.fromEntries(keys.map((key) => [key, null])), page: null })}
        >
          Effacer
        </button>
      )}
    </div>
  );
}

/** Recherche sans tenir compte des accents ni de la casse. */
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export const matches = (query: string, ...texts: (string | null | undefined)[]) =>
  !query.trim() || normalize(texts.filter(Boolean).join(" ")).includes(normalize(query.trim()));

/** Valeurs distinctes d'une colonne, triées, prêtes pour un filtre. */
export const distinct = (values: (string | null | undefined)[]): Choice[] =>
  [...new Set(values.filter((value): value is string => Boolean(value)))]
    .sort((a, b) => a.localeCompare(b, "fr"))
    .map((value) => ({ value, label: value }));
