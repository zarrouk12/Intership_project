/** Jauge en demi-cercle, graduée par les niveaux de l'échelle. */
export function Gauge({ value, segments, label }: { value: number; segments: number; label: string }) {
  const radius = 84;
  const length = Math.PI * radius;
  const gap = 4;
  const piece = length / segments;
  const filled = (Math.max(0, Math.min(100, value)) / 100) * length;
  const arc = `M${110 - radius} 104A${radius} ${radius} 0 0 1 ${110 + radius} 104`;
  return (
    <div className="gauge">
      <svg viewBox="0 0 220 116" role="img" aria-label={`${Math.round(value)} sur 100, ${label}`}>
        {Array.from({ length: segments }, (_, index) => {
          const start = index * piece;
          const reach = Math.max(0, Math.min(piece - gap, filled - start));
          return (
            <g key={index} fill="none" strokeWidth={16}>
              <path d={arc} stroke="var(--track)" strokeDasharray={`${piece - gap} ${length}`} strokeDashoffset={-start} />
              {reach > 0 && (
                <path d={arc} stroke="var(--series-1)" strokeDasharray={`${reach} ${length}`} strokeDashoffset={-start} />
              )}
            </g>
          );
        })}
        <text x="110" y="92" textAnchor="middle" className="gauge-value">
          {Math.round(value)}
        </text>
        <text x="110" y="112" textAnchor="middle" className="tick">
          sur 100
        </text>
      </svg>
      <strong>{label}</strong>
    </div>
  );
}
