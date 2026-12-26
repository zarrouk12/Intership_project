/** Radar d'un profil à critères égaux, comparé à une moyenne. */
export interface RadarAxis {
  label: string;
  value: number;
  average: number;
}

const SIZE = 104;
const CENTER = { x: 190, y: 146 };

/** Coupe un libellé long en deux lignes, au plus près du milieu. */
function lines(label: string): string[] {
  if (label.length < 15 || !label.includes(" ")) return [label];
  const spaces = [...label.matchAll(/ /g)].map((match) => match.index);
  const cut = spaces.reduce((a, b) => (Math.abs(b - label.length / 2) < Math.abs(a - label.length / 2) ? b : a));
  return [label.slice(0, cut), label.slice(cut + 1)];
}

export function Radar({ axes }: { axes: RadarAxis[] }) {
  const point = (index: number, ratio: number) => {
    const angle = (index / axes.length) * 2 * Math.PI - Math.PI / 2;
    return [CENTER.x + Math.cos(angle) * SIZE * ratio, CENTER.y + Math.sin(angle) * SIZE * ratio];
  };
  const shape = (ratio: (axis: RadarAxis) => number) =>
    axes.map((axis, index) => point(index, ratio(axis)).join(",")).join(" ");
  return (
    <svg
      className="radar"
      viewBox="0 0 380 296"
      role="img"
      aria-label={axes.map((axis) => `${axis.label} ${Math.round(axis.value)}`).join(", ")}
    >
      {[0.25, 0.5, 0.75, 1].map((ring) => (
        <polygon key={ring} className="grid" points={shape(() => ring)} />
      ))}
      {axes.map((axis, index) => {
        const [x, y] = point(index, 1);
        return <line key={axis.label} className="grid" x1={CENTER.x} y1={CENTER.y} x2={x} y2={y} />;
      })}
      <polygon className="radar-average" points={shape((axis) => axis.average / 100)} />
      <polygon className="radar-value" points={shape((axis) => axis.value / 100)} />
      {axes.map((axis, index) => {
        const [cx, cy] = point(index, axis.value / 100);
        const [x, y] = point(index, 1.13);
        const text = lines(axis.label);
        const anchor = Math.abs(x - CENTER.x) < 4 ? "middle" : x > CENTER.x ? "start" : "end";
        // Au-dessus du centre le texte remonte, au-dessous il descend.
        const start = y < CENTER.y - 90 ? y - (text.length - 1) * 14 - 2 : y > CENTER.y + 90 ? y + 10 : y - 4;
        return (
          <g key={axis.label}>
            <circle className="dot" cx={cx} cy={cy} r={4} />
            <text x={x} y={start} textAnchor={anchor} className="tick">
              {text.map((part, line) => (
                <tspan key={part} x={x} dy={line === 0 ? 0 : 14}>
                  {part}
                  {line === text.length - 1 && <tspan className="chart-label"> {Math.round(axis.value)}</tspan>}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
