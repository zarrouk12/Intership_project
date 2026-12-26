import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, get } from "@/api/client";
import type { PrioritizeResult, PortfolioRow } from "@/api/types";
import { invalidatePortfolio } from "@/features/opportunities/queries";

export const usePrioritize = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      weights?: Record<string, number>;
      wave_size?: number;
      apply_synergies?: boolean;
    }) => {
      const { data } = await api.post<PrioritizeResult>("/opportunities/prioritize", payload);
      return data;
    },
    onSuccess: () => invalidatePortfolio(queryClient),
  });
};

export const usePortfolio = () =>
  useQuery({ queryKey: ["portfolio"], queryFn: () => get<PortfolioRow[]>("/dashboards/portfolio") });
