import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, get } from "@/api/client";
import type { Assessment, AssessmentDetail, AssessmentResponse, Readiness } from "@/api/types";

/** Sans campagne, le backend répond 404 : l'écran n'active la lecture que s'il en existe une. */
export const useReadiness = (enabled = true) =>
  useQuery({
    queryKey: ["readiness"],
    queryFn: () => get<Readiness>("/diagnostic/readiness"),
    enabled,
  });

export const useAssessments = (enabled = true) =>
  useQuery({
    queryKey: ["assessments"],
    queryFn: () => get<Assessment[]>("/diagnostic/assessments"),
    enabled,
  });

/** Ouvre une campagne ; le backend y place le questionnaire standard, à remplir. */
export const useCreateAssessment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const { data } = await api.post<AssessmentDetail>("/diagnostic/assessments", payload);
      return data;
    },
    // La liste est relue avant de rendre la main : l'écran connaît alors la campagne.
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ["readiness"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      await queryClient.invalidateQueries({ queryKey: ["assessments"] });
    },
  });
};

/** Detail d'une campagne avec ses reponses : c'est la base du questionnaire editable. */
export const useAssessmentDetail = (assessmentId?: number) =>
  useQuery({
    queryKey: ["assessment", assessmentId],
    queryFn: () => get<AssessmentDetail>(`/diagnostic/assessments/${assessmentId}`),
    enabled: Boolean(assessmentId),
  });

/**
 * Enregistre les reponses modifiees, une requete par dimension.
 *
 * Le backend recalcule le readiness et le taux de completion a partir des reponses :
 * il n'y a donc rien d'autre a synchroniser que l'invalidation du cache.
 */
export const useSaveResponses = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      changes: { id: number; score?: number; confidence?: number; weight?: number; evidence?: string | null }[],
    ) => {
      const saved: AssessmentResponse[] = [];
      for (const change of changes) {
        const { id, ...payload } = change;
        const { data } = await api.patch<AssessmentResponse>(`/diagnostic/responses/${id}`, payload);
        saved.push(data);
      }
      return saved;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["readiness"] });
      queryClient.invalidateQueries({ queryKey: ["assessment"] });
      queryClient.invalidateQueries({ queryKey: ["assessments"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
};
