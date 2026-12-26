/**
 * Questionnaire de diagnostic.
 *
 * Seules les dimensions modifiées sont envoyées ; le backend recalcule ensuite la
 * maturité. Une confiance nulle veut dire « pas encore évaluée » : la dimension sort du
 * score au lieu d'y compter pour zéro.
 */
import { useState } from "react";
import type { FormEvent } from "react";

import type { AssessmentResponse } from "@/api/types";
import { Dialog } from "@/components/Dialog";
import { ErrorState, Loading, Meter } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { plural } from "@/lib/format";
import { useAssessmentDetail, useSaveResponses } from "./queries";

interface Draft {
  score: number;
  weight: number;
  confidence: number;
  evidence: string;
}

const CONFIDENCE = [
  { value: 0, label: "Pas encore évaluée" },
  { value: 0.25, label: "Faible, déclaratif" },
  { value: 0.5, label: "Moyenne, en partie étayée" },
  { value: 0.75, label: "Bonne, étayée" },
  { value: 1, label: "Élevée, preuve vérifiée" },
];

const AXES = [
  { code: "technique", label: "Volet technique" },
  { code: "metier", label: "Volet métier et organisation" },
];

const draftOf = ({ score, weight, confidence, evidence }: AssessmentResponse): Draft => ({
  score,
  weight,
  confidence,
  evidence: evidence ?? "",
});

const isDirty = (draft: Draft, response: AssessmentResponse) => {
  const saved = draftOf(response);
  return (Object.keys(saved) as (keyof Draft)[]).some((key) => draft[key] !== saved[key]);
};

function Dimension({
  response,
  draft,
  readOnly,
  onChange,
}: {
  response: AssessmentResponse;
  draft: Draft;
  readOnly: boolean;
  onChange: (patch: Partial<Draft>) => void;
}) {
  const id = `dimension-${response.id}`;
  // La valeur enregistrée peut sortir des cinq crans proposés : elle reste affichée.
  const levels = CONFIDENCE.some((item) => item.value === draft.confidence)
    ? CONFIDENCE
    : [...CONFIDENCE, { value: draft.confidence, label: `${Math.round(draft.confidence * 100)} %` }];
  return (
    <fieldset className="question" disabled={readOnly}>
      <legend>
        {response.dimension_label}
        {response.is_critical && <span className="muted"> (critique)</span>}
        {isDirty(draft, response) && <span className="badge badge-green">Modifiée</span>}
      </legend>
      {/* La question générique ne fait que répéter l'intitulé. */}
      {response.question && !response.question.includes(response.dimension_label) && <p className="muted">{response.question}</p>}
      <div className="question-fields">
        <div role="radiogroup" aria-label="Note de 0 à 5" className="rating">
          {[0, 1, 2, 3, 4, 5].map((level) => (
            <label key={level}>
              <input
                type="radio"
                name={`${id}-score`}
                className="visually-hidden"
                checked={draft.confidence > 0 && draft.score === level}
                // Noter une dimension revient à l'évaluer : elle reçoit une confiance par défaut.
                onChange={() => onChange({ score: level, confidence: draft.confidence || 0.75 })}
              />
              <span>{level}</span>
            </label>
          ))}
        </div>
        <div className="field">
          <label htmlFor={`${id}-confidence`}>Confiance</label>
          <select
            id={`${id}-confidence`}
            className="select"
            value={draft.confidence}
            onChange={(event) => onChange({ confidence: Number(event.target.value) })}
          >
            {levels.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-weight`}>Poids</label>
          <input
            id={`${id}-weight`}
            className="input"
            type="number"
            required
            min={0.1}
            max={5}
            step={0.1}
            value={draft.weight || ""}
            onChange={(event) => onChange({ weight: Number(event.target.value) })}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-evidence`}>Preuve</label>
        <textarea
          id={`${id}-evidence`}
          className="textarea textarea-short"
          value={draft.evidence}
          onChange={(event) => onChange({ evidence: event.target.value })}
        />
      </div>
    </fieldset>
  );
}

export default function DiagnosticDrawer({ assessmentId, onClose }: { assessmentId: number; onClose: () => void }) {
  const { can } = useAuth();
  const readOnly = !can("diagnostic.answer");
  const { data, isLoading, error } = useAssessmentDetail(assessmentId);
  const save = useSaveResponses();
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [remaining, setRemaining] = useState(false);

  const responses = data?.responses ?? [];
  const current = (response: AssessmentResponse) => drafts[response.id] ?? draftOf(response);
  const changed = responses.filter((response) => isDirty(current(response), response));
  const answered = responses.filter((response) => current(response).confidence > 0).length;
  // Filtre sur l'état enregistré : une dimension ne disparaît pas pendant qu'on la note.
  const visible = remaining ? responses.filter((response) => response.confidence === 0) : responses;

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate(
      changed.map((response) => {
        const { evidence, ...values } = current(response);
        return { id: response.id, ...values, evidence: evidence.trim() || null };
      }),
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog
      title={readOnly ? "Questionnaire de diagnostic" : "Compléter le diagnostic"}
      placement="right"
      wide
      onClose={onClose}
      dirty={changed.length > 0}
      footer={(close) => (
        <>
          {changed.length > 0 && (
            <span className="muted foot-note">{plural(changed.length, "dimension modifiée", "dimensions modifiées")}</span>
          )}
          <button type="button" className="btn" onClick={close}>
            Fermer
          </button>
          {!readOnly && (
            <button
              type="submit"
              form="diagnostic-form"
              className="btn btn-primary"
              disabled={save.isPending || !changed.length}
            >
              {save.isPending ? "Enregistrement" : "Enregistrer"}
            </button>
          )}
        </>
      )}
    >
      {isLoading && <Loading />}
      {error && <ErrorState error={error} />}
      {data && (
        <form id="diagnostic-form" onSubmit={submit}>
          <div className="progress">
            <span>
              {answered} dimensions évaluées sur {responses.length}
            </span>
            <Meter ratio={responses.length ? answered / responses.length : 0} />
          </div>
          <p className="muted">
            {readOnly
              ? "Votre rôle permet de consulter ce questionnaire, pas de le remplir."
              : "Une dimension pas encore évaluée ne compte pas dans le score."}
          </p>
          {responses.some((response) => response.confidence === 0) && (
            <label className="check">
              <input type="checkbox" checked={remaining} onChange={(event) => setRemaining(event.target.checked)} />
              <span>Montrer seulement ce qui reste à évaluer</span>
            </label>
          )}
          {AXES.map(({ code, label }) => {
            const group = visible.filter((response) => response.axis === code);
            return (
              group.length > 0 && (
                <section key={code} className="question-group">
                  <h3>{label}</h3>
                  {group.map((response) => (
                    <Dimension
                      key={response.id}
                      response={response}
                      draft={current(response)}
                      readOnly={readOnly}
                      onChange={(patch) =>
                        setDrafts((all) => ({
                          ...all,
                          [response.id]: { ...(all[response.id] ?? draftOf(response)), ...patch },
                        }))
                      }
                    />
                  ))}
                </section>
              )
            );
          })}
          {save.error && <ErrorState error={save.error} />}
        </form>
      )}
    </Dialog>
  );
}
