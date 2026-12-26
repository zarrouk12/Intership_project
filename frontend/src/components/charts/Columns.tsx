/** Colonnes verticales, une ou deux séries ; la valeur est écrite en tête de colonne. */
import { Link } from "react-router-dom";

export interface ColumnItem {
  label: string;
  values: number[];
  /** Point de départ d'une colonne en cascade. */
  from?: number;
  colors: string[];
  to?: string;
}

export function Columns({
  items,
  format,
  height = 210,
}: {
  items: ColumnItem[];
  format: (value: number) => string;
  height?: number;
}) {
  const top = Math.max(...items.flatMap((item) => item.values.map((value) => (item.from ?? 0) + value)), 0) || 1;
  const Item = ({ item }: { item: ColumnItem }) => (
    <>
      <span className="column-plot" style={{ height }}>
        {item.values.map((value, index) => (
          <span
            key={index}
            className="column"
            style={{ bottom: `${((item.from ?? 0) / top) * 86}%`, height: `${(value / top) * 86}%`, color: item.colors[index] }}
          >
            <b>{format(value)}</b>
          </span>
        ))}
      </span>
      <span className="column-label">{item.label}</span>
    </>
  );
  return (
    <ul className="columns">
      {items.map((item) => (
        <li key={item.label}>
          {item.to ? (
            <Link to={item.to}>
              <Item item={item} />
            </Link>
          ) : (
            <Item item={item} />
          )}
        </li>
      ))}
    </ul>
  );
}
