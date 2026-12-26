/** Cadre commun des graphiques : titre, légende, et les mêmes chiffres en tableau. */
import { useState } from "react";
import type { ReactNode } from "react";

import { IconChart, IconTable } from "@/components/Icons";
import { Section } from "@/components/ui";

export interface ChartTable {
  columns: string[];
  rows: (string | number)[][];
}

export interface LegendItem {
  label: string;
  color: string;
  /** Trait pour une courbe ou un seuil, pastille pour une surface. */
  line?: boolean;
  dashed?: boolean;
  /** Losange, comme une gate sur le calendrier. */
  diamond?: boolean;
}

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="legend">
      {items.map((item) => (
        <li key={item.label}>
          <span
            className={`legend-key ${item.dashed ? "dashed" : item.line ? "line" : item.diamond ? "diamond" : ""}`}
            style={{ color: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export function ChartPanel({
  title,
  note,
  legend,
  table,
  action,
  children,
}: {
  title: string;
  note?: ReactNode;
  legend?: LegendItem[];
  table: ChartTable;
  action?: ReactNode;
  children: ReactNode;
}) {
  const [figures, setFigures] = useState(false);
  const label = figures ? "Revenir au graphique" : "Voir les chiffres";
  return (
    <Section
      title={title}
      note={note}
      action={
        <>
          {action}
          <button
            type="button"
            className="icon-button chart-toggle"
            onClick={() => setFigures(!figures)}
            aria-label={`${label} : ${title}`}
            title={label}
          >
            {figures ? <IconChart size={17} /> : <IconTable size={17} />}
          </button>
        </>
      }
    >
      {figures ? (
        <div className="chart-table">
          <table>
            <thead>
              <tr>
                {table.columns.map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, position) => (
                    <td key={position}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {legend && <Legend items={legend} />}
          {children}
        </>
      )}
    </Section>
  );
}
