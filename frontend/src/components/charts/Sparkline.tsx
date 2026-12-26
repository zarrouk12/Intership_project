/** Courbe miniature des relevés d'un indicateur ; le trait pointillé est sa cible. */
export function Sparkline({ values, target, label }: { values: number[]; target?: number | null; label: string }) {
  if (values.length < 2) return null;
  const width = 132;
  const height = 40;
  const pad = 6;
  const all = target == null ? values : [...values, target];
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const x = (index: number) => pad + (index / (values.length - 1)) * (width - 2 * pad);
  const y = (value: number) => pad + ((high - value) / (high - low || 1)) * (height - 2 * pad);
  const line = values.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  return (
    <svg className="sparkline" width={width} height={height} role="img" aria-label={label}>
      {target != null && <line className="threshold" x1={0} x2={width} y1={y(target)} y2={y(target)} />}
      <polyline className="spark" points={line} />
      <circle className="dot" cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={4} />
    </svg>
  );
}
