/**
 * Réglage des critères de priorité, puis lecture de l'effet sur le classement.
 *
 * Le backend ramène les poids à un total de 100 % : seul leur rapport compte. Le
 * pourcentage affiché ici suit le même calcul.
 */
import { useState } from "react";

import type { PortfolioRow, PrioritizeResult } from "@/api/types";
import { Dialog } from "@/components/Dialog";
import { ErrorState } from "@/components/ui";
import { useReference } from "@/features/opportunities/queries";
import { formatPercent, plural } from "@/lib/format";
import { usePrioritize } from "./queries";

const CRITERIA = [
  { key: "impact_business", label: "Impact métier", help: "Bénéfice opérationnel attendu" },
  { key: "impact_financial", label: "Impact financier", help: "Gains chiffrés et effet sur le résultat" },
  { key: "feasibility", label: "Faisabilité technique", help: "Données, compétences, intégration" },
  { key: "alignment", label: "Alignement stratégique", help: "Cohérence avec les priorités du groupe" },
  { key: "readiness", label: "Maturité de l'organisation", help: "Capacité à absorber le changement" },
  { key: "synergies", label: "Synergies", help: "Réutilisation entre départements" },
];

const percent = (weights: Record<string, number> | undefined, key: string) => Math.round((weights?.[key] ?? 0) * 100);

function Moves({ result, before }: { result: PrioritizeResult; before: Map<number, number> }) {
  const moved = result.items.filter((item) => before.has(item.id) && before.get(item.id) !== item.priority_rank);
  return (
    <section className="section" aria-live="polite">
      <header className="section-head">
        <h2>{moved.length ? plural(moved.length, "changement") + " de rang" : "Classement inchangé"}</h2>
        <p>Le nouveau classement est enregistré.</p>
      </header>
      <ul className="records">
        {moved.map((item) => {
          const gain = before.get(item.id)! - item.priority_rank;
          return (
            <li key={item.id} className="record">
              <span className="record-main">
                <strong>{item.title}</strong>
                <span>
                  {gain > 0 ? "Gagne" : "Perd"} {plural(Math.abs(gain), "place")}
                </span>
              </span>
              <span>
                {before.get(item.id)}
                <span className="visually-hidden"> devient </span>
                <span aria-hidden="true"> → </span>
                <strong>{item.priority_rank}</strong>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function PrioritizeDrawer({ rows, onClose }: { rows: PortfolioRow[]; onClose: () => void }) {
  const { data: reference } = useReference();
  const prioritize = usePrioritize();

  const [edited, setEdited] = useState<Record<string, number>>({});
  const [waveSize, setWaveSize] = useState(6);
  const [synergies, setSynergies] = useState(false);
  // Rangs relevés juste avant le calcul : la liste se rafraîchit aussitôt après.
  const [before, setBefore] = useState(new Map<number, number>());

  const weights = Object.fromEntries(
    CRITERIA.map(({ key }) => [key, edited[key] ?? percent(reference?.scoring_weights, key)]),
  );
  const total = Object.values(weights).reduce((sum, value) => sum + value, 0);
  const waveValid = waveSize >= 1 && waveSize <= 50;

  function run() {
    setBefore(new Map(rows.flatMap((row) => (row.priority_rank ? [[row.id, row.priority_rank]] : []))));
    prioritize.mutate({
      weights: Object.fromEntries(Object.entries(weights).map(([key, value]) => [key, value / 100])),
      wave_size: waveSize,
      apply_synergies: synergies,
    });
  }

  return (
    <Dialog
      title="Critères de priorité"
      placement="right"
      wide
      onClose={onClose}
      footer={(close) => (
        <>
          <button type="button" className="btn" onClick={close}>
            Fermer
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={run}
            disabled={prioritize.isPending || total === 0 || !waveValid || !reference}
          >
            {prioritize.isPending ? "Calcul en cours" : "Recalculer le classement"}
          </button>
        </>
      )}
    >
      <p className="prose muted">
        Le classement recalculé remplace l'actuel pour toute l'organisation. Seul le rapport entre les poids
        compte ; la pénalité de risque s'applique ensuite.
      </p>
      {CRITERIA.map(({ key, label, help }) => (
        <div className="weight" key={key}>
          <label htmlFor={`weight-${key}`}>
            {label}
            <span className="help">{help}</span>
          </label>
          <input
            id={`weight-${key}`}
            type="range"
            min={0}
            max={50}
            value={weights[key]}
            onChange={(event) => setEdited({ ...edited, [key]: Number(event.target.value) })}
          />
          <output htmlFor={`weight-${key}`}>{formatPercent(total ? (weights[key] / total) * 100 : 0)}</output>
        </div>
      ))}
      {total === 0 ? (
        <p className="alert-text">Donnez un poids à au moins un critère.</p>
      ) : (
        CRITERIA.some(({ key }) => weights[key] !== percent(reference?.default_scoring_weights, key)) && (
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() =>
              setEdited(
                Object.fromEntries(CRITERIA.map(({ key }) => [key, percent(reference?.default_scoring_weights, key)])),
              )
            }
          >
            Rétablir les poids d'origine
          </button>
        )
      )}

      <div className="field weight-wave">
        <label htmlFor="wave-size">Opportunités par vague de lancement</label>
        <input
          id="wave-size"
          className="input"
          type="number"
          min={1}
          max={50}
          value={waveSize || ""}
          onChange={(event) => setWaveSize(Number(event.target.value))}
        />
        <span className="help">
          {waveValid ? `${plural(Math.ceil(rows.length / waveSize), "vague")} au total` : "Entre 1 et 50"}
        </span>
      </div>
      <label className="check">
        <input type="checkbox" checked={synergies} onChange={(event) => setSynergies(event.target.checked)} />
        <span>
          Recalculer les synergies à partir des dépendances
          <span className="help">Remplace les notes de synergie saisies en atelier.</span>
        </span>
      </label>
      {prioritize.error && <ErrorState error={prioritize.error} />}
      {prioritize.data && <Moves result={prioritize.data} before={before} />}
    </Dialog>
  );
}
