import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, get } from "@/api/client";
import type { DuplicatePair, Opportunity, Questionnaire, Reference } from "@/api/types";

export interface OpportunityFilters {
  department_id?: number;
  ai_type?: string;
  phase?: string;
  status?: string;
  min_score?: number;
  search?: string;
}

export const useOpportunities = (filters: OpportunityFilters = {}) =>
  useQuery({
    queryKey: ["opportunities", filters],
    queryFn: () => get<Opportunity[]>("/opportunities", filters as Record<string, unknown>),
  });

export const useOpportunity = (id?: number) =>
  useQuery({
    queryKey: ["opportunity", id],
    queryFn: () => get<Opportunity>(`/opportunities/${id}`),
    enabled: Boolean(id),
  });

export const useReference = () =>
  useQuery({
    queryKey: ["reference"],
    queryFn: () => get<Reference>("/opportunities/reference"),
    staleTime: 30 * 60 * 1000,
  });

export const useQuestionnaire = (departmentId?: number) =>
  useQuery({
    queryKey: ["questionnaire", departmentId ?? null],
    queryFn: () =>
      get<Questionnaire>(
        "/opportunities/questionnaire",
        departmentId ? { department_id: departmentId } : undefined,
      ),
  });

/** Invalide tout ce qui depend du portefeuille apres une ecriture. */
export function invalidatePortfolio(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["opportunities"] });
  queryClient.invalidateQueries({ queryKey: ["opportunity"] });
  queryClient.invalidateQueries({ queryKey: ["portfolio"] });
  queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  queryClient.invalidateQueries({ queryKey: ["dashboard-department"] });
  queryClient.invalidateQueries({ queryKey: ["duplicates"] });
  queryClient.invalidateQueries({ queryKey: ["sheet"] });
}

export const useCreateOpportunity = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const { data } = await api.post<Opportunity>("/opportunities", payload);
      return data;
    },
    onSuccess: () => invalidatePortfolio(queryClient),
  });
};

export const useUpdateOpportunity = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...payload }: { id: number } & Record<string, unknown>) => {
      const { data } = await api.patch<Opportunity>(`/opportunities/${id}`, payload);
      return data;
    },
    onSuccess: () => invalidatePortfolio(queryClient),
  });
};

export const useDeleteOpportunity = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/opportunities/${id}`);
      return id;
    },
    onSuccess: () => invalidatePortfolio(queryClient),
  });
};

export const useDuplicates = (minSimilarity = 0.3, enabled = true) =>
  useQuery({
    queryKey: ["duplicates", minSimilarity],
    queryFn: () => get<DuplicatePair[]>("/crossings/duplicates", { min_similarity: minSimilarity }),
    enabled,
  });
