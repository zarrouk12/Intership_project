/** Un champ du questionnaire, avec son aide et son erreur. */
import type { QuestionnaireQuestion } from "@/api/types";
import type { FormValue } from "./formState";

export function QuestionField({
  question,
  value,
  error,
  onChange,
}: {
  question: QuestionnaireQuestion;
  value: FormValue;
  error?: string;
  onChange: (value: FormValue) => void;
}) {
  if (question.type === "boolean") {
    return (
      <label className="check">
        <input
          id={question.field}
          type="checkbox"
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>{question.label}</span>
      </label>
    );
  }

  const numeric = question.type === "number" || question.type === "scale";
  const help = question.type === "scale" ? `De ${question.min ?? 0} à ${question.max ?? 100}` : question.unit;
  const described = [error && `${question.field}-error`, help && `${question.field}-help`].filter(Boolean).join(" ");
  const shared = {
    id: question.field,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": described || undefined,
    "aria-required": question.required || undefined,
  };

  return (
    <div className={question.type === "textarea" ? "field wide" : "field"}>
      <label htmlFor={question.field}>
        {question.label}
        {question.required && <span className="muted"> (obligatoire)</span>}
      </label>
      {question.type === "textarea" ? (
        <textarea
          {...shared}
          className="textarea"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...shared}
          className="input"
          type={numeric ? "number" : "text"}
          inputMode={numeric ? "decimal" : undefined}
          step={numeric ? "any" : undefined}
          value={typeof value === "string" || typeof value === "number" ? value : ""}
          onChange={(event) => {
            const text = event.target.value;
            onChange(numeric ? (text === "" ? null : Number(text)) : text);
          }}
        />
      )}
      {error && (
        <span className="field-error" id={`${question.field}-error`}>
          {error}
        </span>
      )}
      {help && (
        <span className="help" id={`${question.field}-help`}>
          {help}
        </span>
      )}
    </div>
  );
}
