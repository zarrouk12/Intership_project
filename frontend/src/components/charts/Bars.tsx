/** Barres horizontales : une ligne par catégorie, une barre par série. */
export interface BarItem {
  label: string;
  values: number[];
}

export function Bars({
  items,
  colors = ["var(--series-1)"],
  format,
}: {
  items: BarItem[];
  colors?: string[];
  format: (value: number) => string;
}) {
  const max = Math.max(...items.flatMap((item) => item.values), 0) || 1;
  return (
    <ul className="hbars">
      {items.map((item) => (
        <li key={item.label}>
          <span className="hbars-label">{item.label}</span>
          <span className="hbars-plot">
            {item.values.map((value, index) => (
              <span className="hbar" key={index}>
                <span style={{ width: `${(Math.max(0, value) / max) * 100}%`, background: colors[index] }} />
                <b>{format(value)}</b>
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
