/**
 * Tableau triable et paginé. Tri et page vivent dans l'URL.
 *
 * Sur téléphone, chaque ligne devient un bloc : la première colonne en titre, les
 * autres précédées de leur intitulé. Aucun défilement horizontal.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { useUrlState } from "@/lib/useUrlState";
import { EmptyState } from "./ui";

export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  /** Présente : la colonne se trie sur cette valeur. */
  sort?: (row: T) => string | number | null | undefined;
  /** Premier sens appliqué au clic ; décroissant pour les montants et les scores. */
  first?: "asc" | "desc";
  numeric?: boolean;
  /** Colonne secondaire, retirée sur téléphone. */
  wide?: boolean;
}

const PAGE_SIZE = 25;

function compare(a: string | number | null | undefined, b: string | number | null | undefined, sign: number) {
  // Une valeur absente reste en fin de liste dans les deux sens.
  if (a == null || b == null) return a == null ? (b == null ? 0 : 1) : -1;
  const order = typeof a === "string" ? a.localeCompare(String(b), "fr") : a - Number(b);
  return order * sign;
}

const cellClass = ({ numeric, wide }: { numeric?: boolean; wide?: boolean }) =>
  [numeric && "numeric", wide && "wide"].filter(Boolean).join(" ") || undefined;

export function DataTable<T extends { id: number | string }>({
  label,
  columns,
  rows,
  defaultSort,
  empty,
  href,
  onOpen,
}: {
  /** Décrit le tableau aux lecteurs d'écran. */
  label: string;
  columns: Column<T>[];
  rows: T[];
  defaultSort?: string;
  empty: string;
  /** Ouvre la ligne : lien porté par la première colonne, étendu à toute la ligne. */
  href?: (row: T) => string;
  onOpen?: (row: T) => void;
}) {
  const { read, write } = useUrlState();
  const sorted = columns.find((column) => column.key === (read("tri") || defaultSort) && column.sort);
  const direction = (read("sens") || sorted?.first || "asc") as "asc" | "desc";

  const ordered = sorted?.sort
    ? [...rows].sort((a, b) => compare(sorted.sort!(a), sorted.sort!(b), direction === "asc" ? 1 : -1))
    : rows;

  const pages = Math.max(1, Math.ceil(ordered.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(read("page")) || 1));
  const from = (page - 1) * PAGE_SIZE;
  const visible = ordered.slice(from, from + PAGE_SIZE);

  if (!rows.length) return <EmptyState label={empty} />;

  function sortBy(column: Column<T>) {
    const next =
      column.key === sorted?.key ? (direction === "asc" ? "desc" : "asc") : (column.first ?? "asc");
    write({ tri: column.key, sens: next, page: null });
  }

  const open = (row: T, content: ReactNode) => {
    if (href) return <Link className="row-link" to={href(row)}>{content}</Link>;
    if (onOpen) {
      return (
        <button type="button" className="row-link" onClick={() => onOpen(row)}>
          {content}
        </button>
      );
    }
    return content;
  };

  return (
    <div className="table-box">
      <table className="table">
        <caption className="visually-hidden">{label}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cellClass(column)}
                aria-sort={column === sorted ? (direction === "asc" ? "ascending" : "descending") : undefined}
              >
                {column.sort ? (
                  <button type="button" onClick={() => sortBy(column)}>
                    {column.label}
                    <span aria-hidden="true">{column === sorted ? (direction === "asc" ? "▲" : "▼") : ""}</span>
                  </button>
                ) : (
                  column.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((row) => (
            <tr key={row.id} className={href || onOpen ? "opens" : undefined}>
              {columns.map((column, index) => (
                <td
                  key={column.key}
                  data-label={column.label}
                  className={cellClass(column)}
                >
                  {index === 0 ? open(row, column.render(row)) : column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          <span>
            {from + 1} à {from + visible.length} sur {ordered.length}
          </span>
          <button type="button" className="btn" disabled={page === 1} onClick={() => write({ page: String(page - 1) })}>
            Précédente
          </button>
          <button type="button" className="btn" disabled={page === pages} onClick={() => write({ page: String(page + 1) })}>
            Suivante
          </button>
        </nav>
      )}
    </div>
  );
}
