import type { DimensionScore, Readiness } from "@/api/types";

/**
 * Export du diagnostic au format CSV.
 *
 * Le fichier est construit depuis les donnees deja chargees, sans appel supplementaire,
 * et remis par un blob : rien ne transite par l'URL.
 */
export function exportCsv(readiness: Readiness, campaign: string) {
  const escape = (value: unknown) => {
    // Un tableur exécuterait un texte qui commence par l'un de ces signes.
    const formula = typeof value === "string" && /^[=+\-@\t]/.test(value);
    const text = value === null || value === undefined ? "" : `${formula ? "'" : ""}${value}`;
    return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };

  const header = [
    "Axe", "Code", "Dimension", "Note sur 5", "Poids", "Confiance",
    "Instruite", "Critique", "Statut", "Preuve",
  ];
  const statut = (d: DimensionScore) =>
    !d.is_answered ? "À instruire" : d.is_blocking ? "Bloquante" : d.is_watch ? "Vigilance" : "Conforme";

  const rows = readiness.dimensions.map((d) => [
    d.axis === "technique" ? "Technique" : "Métier",
    d.dimension_code,
    d.dimension_label,
    d.is_answered ? d.score : "",
    d.weight,
    d.is_answered ? d.confidence : "",
    d.is_answered ? "oui" : "non",
    d.is_critical ? "oui" : "non",
    statut(d),
    d.evidence ?? "",
  ]);

  const synthese = [
    [],
    ["Score global sur 100", readiness.global_score],
    ["Niveau de maturité", `${readiness.level} - ${readiness.level_label}`],
    ["Moyenne technique sur 5", readiness.technical_average],
    ["Moyenne metier sur 5", readiness.business_average],
    ["Completion", `${readiness.answered_count}/${readiness.total_count}`],
  ];

  // Separateur point-virgule : Excel en locale francaise ouvre le fichier sans reglage.
  const csv = [header, ...rows, ...synthese]
    .map((row) => row.map(escape).join(";"))
    .join("\r\n");

  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `diagnostic-readiness-${campaign.replace(/\s+/g, "-").toLowerCase()}.csv`;
  // L'ancre doit etre attachee au document : un lien detache ne declenche pas le
  // telechargement dans tous les navigateurs.
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // La revocation est differee pour ne pas couper le telechargement en cours.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
