/** Dossiers par phase, de l'idée à la production ; une colonne ouvre sa liste. */
import type { PhaseBucket } from "@/api/types";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { Columns } from "@/components/charts/Columns";
import { plural } from "@/lib/format";

export function PhaseColumns({ phases, link }: { phases: PhaseBucket[]; link?: string }) {
  const total = phases.reduce((sum, phase) => sum + phase.count, 0);
  return (
    <ChartPanel
      title="Où en sont les dossiers"
      note={plural(total, "dossier")}
      table={{ columns: ["Phase", "Dossiers"], rows: phases.map((phase) => [phase.label, phase.count]) }}
    >
      <Columns
        height={236}
        format={String}
        items={phases.map((phase, index) => ({
          // Césures facultatives : sur téléphone, cinq colonnes laissent peu de place.
          label: phase.label
            .replace(" / ", " et ")
            .replace("Qualification", "Qualifi\u00adcation")
            .replace("production", "produc\u00adtion"),
          values: [phase.count],
          colors: [`var(--step-${index + 1})`],
          to: link && phase.count > 0 ? `${link}?phase=${phase.code}` : undefined,
        }))}
      />
    </ChartPanel>
  );
}
