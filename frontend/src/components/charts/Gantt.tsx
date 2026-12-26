/** Calendrier : phases en barres, gates en losange, aujourd'hui en trait vertical. */
import { Link } from "react-router-dom";

import { formatDate } from "@/lib/format";

export interface GanttRow {
  key: number | string;
  label: string;
  detail?: string;
  to?: string;
  /** `step` : rang de la phase, de 1 à 5, qui fixe sa teinte. */
  bars: { label: string; from: string; to?: string | null; step: number }[];
  gate?: { label: string; date: string; done?: boolean } | null;
}

const DAY = 86_400_000;
const at = (iso: string) => new Date(iso).getTime();

export function Gantt({ rows }: { rows: GanttRow[] }) {
  const now = Date.now();
  const dates = rows.flatMap((row) => [
    ...row.bars.flatMap((bar) => [at(bar.from), bar.to ? at(bar.to) : now]),
    ...(row.gate ? [at(row.gate.date)] : []),
  ]);
  if (!dates.length) return null;
  const start = Math.min(...dates) - 6 * DAY;
  const end = Math.max(...dates, now) + 14 * DAY;
  const place = (time: number) => ((time - start) / (end - start)) * 100;

  const months: Date[] = [];
  const cursor = new Date(start);
  cursor.setDate(1);
  cursor.setHours(0, 0, 0, 0);
  for (cursor.setMonth(cursor.getMonth() + 1); cursor.getTime() < end; cursor.setMonth(cursor.getMonth() + 1)) {
    months.push(new Date(cursor));
  }
  const every = Math.ceil(months.length / 6);

  return (
    <div className="gantt">
      <div className="gantt-head" aria-hidden="true">
        <span />
        <span className="gantt-track">
          {months.map(
            (month, index) =>
              index % every === 0 &&
              place(month.getTime()) < 93 && (
                <span key={month.getTime()} style={{ left: `${place(month.getTime())}%` }}>
                  {month.toLocaleDateString("fr-FR", { month: "short" })}
                  {(index === 0 || month.getMonth() < every) && ` ${String(month.getFullYear()).slice(2)}`}
                </span>
              ),
          )}
        </span>
      </div>
      <ul>
        {rows.map((row) => {
          const late = row.gate && !row.gate.done && at(row.gate.date) + DAY < now;
          const name = (
            <>
              <strong>{row.label}</strong>
              {row.detail && <span>{row.detail}</span>}
            </>
          );
          return (
            <li key={row.key}>
              {row.to ? (
                <Link className="gantt-name" to={row.to}>
                  {name}
                </Link>
              ) : (
                <span className="gantt-name">{name}</span>
              )}
              <span className="gantt-track">
                {months.map(
                  (month, index) =>
                    index % every === 0 && (
                      <span key={month.getTime()} className="gantt-rule" style={{ left: `${place(month.getTime())}%` }} />
                    ),
                )}
                {row.bars.map((bar) => {
                  const from = place(at(bar.from));
                  return (
                    <span
                      key={bar.label}
                      className="gantt-bar"
                      style={{
                        left: `${from}%`,
                        width: `${Math.max(0.6, place(bar.to ? at(bar.to) : now) - from)}%`,
                        background: `var(--step-${bar.step})`,
                      }}
                      title={`${bar.label} : du ${formatDate(bar.from)} ${bar.to ? `au ${formatDate(bar.to)}` : "à aujourd'hui"}`}
                    />
                  );
                })}
                <span className="gantt-today" style={{ left: `${place(now)}%` }} />
                {row.gate && (
                  <span
                    className={`gantt-gate ${late ? "late" : row.gate.done ? "done" : ""}`}
                    style={{ left: `${place(at(row.gate.date))}%` }}
                    title={`${row.gate.label}, le ${formatDate(row.gate.date)}${late ? " (en retard)" : ""}`}
                  />
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
