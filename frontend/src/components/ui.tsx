/** Primitives partagées par les écrans. */
import type { ReactNode } from "react";

import { Link, useSearchParams } from "react-router-dom";

import { errorMessage } from "@/api/client";
import { STATUS_LABELS } from "@/lib/format";
import { IconAlert } from "./Icons";

/** Bloc de page : un panneau et son titre. */
export function Section({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="section">
      <header className="section-head">
        <h2>{title}</h2>
        {note && <p>{note}</p>}
        {action && <div className="section-action">{action}</div>}
      </header>
      {children}
    </section>
  );
}

/** Chiffre de la ligne de synthèse. Le premier porte l'information principale. */
export function Figure({
  label,
  value,
  note,
  alert = false,
  children,
}: {
  label: string;
  value: string;
  note?: ReactNode;
  alert?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="figure">
      <dt>{label}</dt>
      <dd>
        <span className={alert ? "figure-value alert-text" : "figure-value"}>{value}</span>
        {children}
        {note && <span className="figure-note">{note}</span>}
      </dd>
    </div>
  );
}

const TONES: Record<string, string> = {
  en_attente: "badge-amber",
  soumis: "badge-amber",
  en_revision: "badge-amber",
  rejete: "badge-red",
  arrete: "badge-red",
  approuve: "badge-green",
  en_run: "badge-green",
  termine: "badge-green",
  actif: "badge-blue",
  en_poc: "badge-blue",
  business_case: "badge-blue",
};

/** Statut d'un dossier : ambre attend une décision, rouge est clos, vert est acquis. */
export function Status({ code }: { code: string }) {
  return <span className={`badge status ${TONES[code] ?? ""}`}>{STATUS_LABELS[code] ?? code}</span>;
}

/** Barre de proportion ; la valeur est toujours écrite à côté. */
export function Meter({ ratio }: { ratio: number }) {
  const width = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <span className="bar-track" aria-hidden="true">
      <span className="bar-fill" style={{ width: `${width}%` }} />
    </span>
  );
}

/** Valeur chiffrée d'un tableau, doublée d'une petite barre pour comparer les lignes. */
export function CellMeter({ ratio, children }: { ratio: number; children: ReactNode }) {
  return (
    <span className="cell-meter">
      {children}
      <Meter ratio={ratio} />
    </span>
  );
}

export function Loading({ label = "Chargement" }: { label?: string }) {
  return (
    <div className="state" role="status">
      <div className="spinner" />
      {label}
    </div>
  );
}

export function ErrorState({ error }: { error: unknown }) {
  return (
    <div className="alert alert-red" role="alert">
      <IconAlert size={18} />
      <div>{errorMessage(error)}</div>
    </div>
  );
}

export function EmptyState({ label }: { label: string }) {
  return <p className="empty">{label}</p>;
}

export function KeyValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="kv">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

/** Onglets d'une page ; l'onglet ouvert vit dans l'URL. */
export function Tabs({ tabs }: { tabs: { key: string; label: string; content: ReactNode }[] }) {
  const [params] = useSearchParams();
  const active = tabs.find((tab) => tab.key === params.get("onglet")) ?? tabs[0];
  if (!active) return null;
  return (
    <>
      <nav className="tabs" aria-label="Rubriques">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            to={{ search: `?onglet=${tab.key}` }}
            replace
            className="tab"
            aria-current={tab === active ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {active.content}
    </>
  );
}
