/** Répartition d'un tout en une seule barre ; la légende porte les nombres. */
import { Legend } from "./ChartPanel";

export function Share({ parts }: { parts: { label: string; count: number; color: string }[] }) {
  return (
    <>
      <div className="share" aria-hidden="true">
        {parts.map((part) => part.count > 0 && <span key={part.label} style={{ flex: part.count, color: part.color }} />)}
      </div>
      <Legend items={parts.map((part) => ({ label: `${part.label} : ${part.count}`, color: part.color }))} />
    </>
  );
}
