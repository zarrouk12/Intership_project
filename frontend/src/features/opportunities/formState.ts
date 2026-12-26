/** Règles du formulaire d'opportunité, sans interface : validation, envoi, brouillon. */
import axios from "axios";

import type { Opportunity, QuestionnaireQuestion } from "@/api/types";

export type FormValue = string | number | boolean | null;
export type Values = Record<string, FormValue>;

/** Champs portés par l'opportunité elle-même ; les autres réponses partent dans `answers`. */
const MODEL_FIELDS = new Set([
  "title", "summary", "as_is_context", "pain_points", "desired_outcome",
  "sponsor", "business_owner", "technical_owner", "volume_per_month",
  "data_available", "data_structured", "data_quality", "ground_truth_available",
  "unstructured_text", "image_or_video", "content_generation", "multi_step_autonomy",
  "rule_based", "repetitive_task", "reporting_need", "process_unstable",
  "regulated_gxp", "human_in_the_loop",
  "impact_business", "impact_financial", "feasibility", "alignment",
  "expected_benefit_eur", "estimated_cost_eur", "risk_probability", "risk_impact",
]);

const isEmpty = (value: FormValue | undefined) =>
  value === null || value === undefined || (typeof value === "string" && !value.trim());

/** Message à afficher sous un champ, ou `null` s'il est valide. */
export function problem(question: QuestionnaireQuestion, value: FormValue | undefined): string | null {
  if (isEmpty(value)) return question.required ? "Ce champ est nécessaire pour qualifier le besoin." : null;
  if (typeof value !== "number") return null;
  const min = question.min ?? 0;
  if (value < min) return `La valeur minimale est ${min}.`;
  if (question.max !== undefined && value > question.max) return `La valeur maximale est ${question.max}.`;
  return null;
}

export function valuesOf(opportunity: Opportunity): Values {
  const values: Values = {};
  for (const [field, value] of Object.entries({ ...opportunity.answers, ...opportunity })) {
    const known = MODEL_FIELDS.has(field) || field in (opportunity.answers ?? {});
    if (known && value !== null && typeof value !== "object") values[field] = value as FormValue;
  }
  return values;
}

/**
 * Corps de la requête. En modification, seuls les champs changés partent : le journal
 * d'audit ne se remplit pas de faux changements. Les réponses propres au département
 * voyagent en bloc, car le backend remplace `answers` d'un seul tenant.
 */
export function payloadOf(values: Values, initial: Values | null): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  const answers: Values = {};
  let answersChanged = initial === null;
  for (const field of new Set([...Object.keys(values), ...Object.keys(initial ?? {})])) {
    const value = values[field] ?? null;
    const changed = initial === null ? !isEmpty(value) : value !== (initial[field] ?? null);
    if (MODEL_FIELDS.has(field)) {
      if (changed) payload[field] = value;
    } else {
      if (!isEmpty(value)) answers[field] = value;
      if (changed) answersChanged = true;
    }
  }
  if (answersChanged) payload.answers = answers;
  return payload;
}

/** Erreurs de validation du backend, rattachées à leur champ. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!axios.isAxiosError(error)) return {};
  const detail = error.response?.data?.detail;
  if (!Array.isArray(detail)) return {};
  return Object.fromEntries(detail.map((item) => [String(item.loc?.at(-1)), "Cette valeur n'est pas acceptée."]));
}

/* ------------------------------------------------------------- brouillon local */
export interface Draft {
  values: Values;
  departmentId: string;
  siteId: string;
}

const draftKey = (userId: number) => `medicacom.brouillon-opportunite.${userId}`;

export function readDraft(userId: number): Draft | null {
  try {
    return JSON.parse(localStorage.getItem(draftKey(userId)) ?? "null");
  } catch {
    return null;
  }
}

/** Le stockage peut être plein ou bloqué : la saisie continue alors sans brouillon. */
export function writeDraft(userId: number, draft: Draft | null): void {
  try {
    if (draft) localStorage.setItem(draftKey(userId), JSON.stringify(draft));
    else localStorage.removeItem(draftKey(userId));
  } catch {
    /* sans brouillon */
  }
}
