/** Circuit de décision d'une fiche : soumission, examen, issue. */
import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";

import type { ProjectSheet } from "@/api/types";
import { DecisionButtons } from "@/components/DecisionDialog";
import type { DecisionChoice } from "@/components/DecisionDialog";
import { DecisionHistory } from "@/components/DecisionHistory";
import { Dialog } from "@/components/Dialog";
import { ErrorState } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { formatDate } from "@/lib/format";
import { useDecideSheet, useSheetDocument, useSubmitSheet } from "./queries";

const CHOICES: DecisionChoice[] = [
  { decision: "go", label: "Approuver",
    consequence: "La fiche est validée. Si l'opportunité n'a pas encore de projet, il est créé avec ses cinq phases." },
  { decision: "revision", label: "Demander une révision",
    consequence: "La fiche revient à son auteur, qui pourra la corriger et la soumettre à nouveau." },
  { decision: "no_go", label: "Rejeter",
    consequence: "Le dossier est clos : il ne pourra plus être soumis." },
];

function SubmitDialog({ opportunityId, onClose }: { opportunityId: number; onClose: () => void }) {
  const submit = useSubmitSheet(opportunityId);
  const [message, setMessage] = useState("");

  function send(event: FormEvent) {
    event.preventDefault();
    submit.mutate(message, { onSuccess: onClose });
  }

  return (
    <Dialog
      title="Soumettre au comité"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" form="submit-form" className="btn btn-primary" disabled={submit.isPending}>
            {submit.isPending ? "Envoi" : "Soumettre"}
          </button>
        </>
      }
    >
      <form id="submit-form" onSubmit={send}>
        <p>
          La fiche est figée dans son état actuel et les décideurs sont prévenus. Une nouvelle version ne sera
          possible qu'après leur réponse.
        </p>
        <div className="field">
          <label htmlFor="submit-message">Ce qui a changé (facultatif)</label>
          <textarea
            id="submit-message"
            className="textarea"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={4000}
            autoFocus
          />
        </div>
        {submit.error && <ErrorState error={submit.error} />}
      </form>
    </Dialog>
  );
}

export function CommitteePanel({ opportunityId, sheet }: { opportunityId: number; sheet: ProjectSheet }) {
  const { can } = useAuth();
  const { data: detail } = useSheetDocument(sheet.document?.id);
  const decide = useDecideSheet(sheet.document?.id);
  const [submitting, setSubmitting] = useState(false);

  const status = sheet.document?.status ?? "brouillon";
  const version = sheet.document?.current_version;
  const submittable = status === "brouillon" || status === "en_revision";

  const situation: Record<string, string> = {
    // Un projet lancé avant le circuit de décision n'a aucun passage enregistré.
    brouillon: sheet.project.id
      ? "Le projet est déjà lancé. Aucun passage de cette fiche en comité n'est enregistré ici."
      : "Cette fiche n'a pas encore été présentée au comité.",
    en_revision: "Le comité demande une révision avant de se prononcer.",
    soumis: `La version ${version} attend la décision du comité${
      detail?.submitted_at ? ` depuis le ${formatDate(detail.submitted_at)}` : ""
    }.`,
    approuve: `Le comité a approuvé la version ${version}.`,
    rejete: "Le comité a rejeté ce dossier.",
  };

  return (
    <section className="aside-block committee">
      <h2>Décision du comité</h2>
      <p className="prose">{situation[status]}</p>
      {status === "soumis" && can("sheet.approve") && (
        <DecisionButtons choices={CHOICES} onDecide={decide.mutateAsync} />
      )}
      {submittable && can("sheet.write") && (
        <button type="button" className="btn btn-primary" onClick={() => setSubmitting(true)}>
          Soumettre au comité
        </button>
      )}
      {sheet.project.id && can("project.read") && (
        <Link className="link" to={`/projets/${sheet.project.id}`}>
          Ouvrir le projet {sheet.project.code}
        </Link>
      )}
      <DecisionHistory
        approvals={detail?.approvals ?? []}
        subject={(item) => (item.version_number ? `version ${item.version_number}` : null)}
      />
      {submitting && <SubmitDialog opportunityId={opportunityId} onClose={() => setSubmitting(false)} />}
    </section>
  );
}
