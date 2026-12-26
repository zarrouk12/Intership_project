/** Formatage francais des nombres, montants et libelles metier. */

const nf = new Intl.NumberFormat("fr-FR");
const nf1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export const formatNumber = (value: number): string => nf.format(Math.round(value));

export const formatDecimal = (value: number): string => nf1.format(value);

/** Montant compact : 2,4 M EUR / 185 k EUR / 940 EUR. */
export function formatEuro(value: number, compact = true): string {
  if (!Number.isFinite(value)) return "-";
  if (compact && Math.abs(value) >= 1_000_000) return `${nf1.format(value / 1_000_000)} M€`;
  if (compact && Math.abs(value) >= 1_000) return `${nf.format(Math.round(value / 1000))} k€`;
  return `${nf.format(Math.round(value))} €`;
}

export function formatPercent(value: number, digits = 0): string {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(value)} %`;
}

export function formatDate(iso?: string | null): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

/** Trimestre civil en cours : « 4e trimestre 2026 ». */
export function currentQuarter(now = new Date()): string {
  const quarter = Math.floor(now.getMonth() / 3) + 1;
  return `${quarter}${quarter === 1 ? "er" : "e"} trimestre ${now.getFullYear()}`;
}

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${nf.format(count)} ${count > 1 ? many : one}`;

/* ------------------------------------------------------- libelles metier */

export const STATUS_LABELS: Record<string, string> = {
  brouillon: "Brouillon",
  evalue: "Évalué",
  business_case: "Business case",
  approuve: "Approuvé",
  en_poc: "En POC",
  en_attente: "En attente du comité",
  rejete: "Rejeté",
  // fiches
  soumis: "Soumise au comité",
  en_revision: "À réviser",
  // projets
  actif: "Actif",
  suspendu: "Suspendu",
  en_run: "En exploitation",
  termine: "Terminé",
  arrete: "Arrêté",
};

export const PHASE_LABELS: Record<string, string> = {
  qualification: "Qualification",
  cadrage: "Cadrage",
  poc: "POC",
  pilote: "Pilote",
  production: "En production",
};

const SEVERITY_LABELS: Record<string, string> = {
  faible: "Faible",
  modere: "Modéré",
  eleve: "Élevé",
  critique: "Critique",
};

export const severityLabel = (code: string): string => SEVERITY_LABELS[code] ?? code;
