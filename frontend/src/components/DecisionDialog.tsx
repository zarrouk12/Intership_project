/** Confirmation d'une décision : conséquence annoncée, motif exigé sauf pour un accord. */
import { useState } from "react";
import type { FormEvent } from "react";

import type { Decision } from "@/api/types";
import { Dialog } from "./Dialog";
import { ErrorState } from "./ui";

export interface DecisionChoice {
  decision: Decision;
  /** Libellé du bouton, repris à l'identique dans la confirmation. */
  label: string;
  consequence: string;
}

export function DecisionButtons({
  choices,
  onDecide,
}: {
  choices: DecisionChoice[];
  onDecide: (payload: { decision: Decision; comment: string | null }) => Promise<unknown>;
}) {
  const [choice, setChoice] = useState<DecisionChoice | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const required = choice !== null && choice.decision !== "go";

  function open(next: DecisionChoice) {
    setComment("");
    setError(null);
    setChoice(next);
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (!choice) return;
    if (required && !comment.trim()) {
      setError(new Error("Indiquez le motif : l'auteur doit savoir quoi corriger ou pourquoi c'est refusé."));
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onDecide({ decision: choice.decision, comment: comment.trim() || null });
      setChoice(null);
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="decision-buttons">
      {choices.map((item) => (
        <button
          key={item.decision}
          type="button"
          className={item.decision === "go" ? "btn btn-primary" : "btn"}
          onClick={() => open(item)}
        >
          {item.label}
        </button>
      ))}
      {choice && (
        <Dialog
          title={choice.label}
          onClose={() => setChoice(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setChoice(null)}>
                Annuler
              </button>
              <button
                type="submit"
                form="decision-form"
                className={choice.decision === "no_go" ? "btn btn-danger" : "btn btn-primary"}
                disabled={pending}
              >
                {pending ? "Enregistrement" : choice.label}
              </button>
            </>
          }
        >
          <form id="decision-form" onSubmit={confirm} noValidate>
            <p>{choice.consequence}</p>
            <div className="field">
              <label htmlFor="decision-comment">{required ? "Motif" : "Commentaire (facultatif)"}</label>
              <textarea
                id="decision-comment"
                className="textarea"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                aria-required={required}
                maxLength={4000}
                autoFocus
              />
            </div>
            {error != null && <ErrorState error={error} />}
          </form>
        </Dialog>
      )}
    </div>
  );
}
