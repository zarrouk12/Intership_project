import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, get } from "@/api/client";

export interface Process {
  id: number;
  code: string;
  name: string;
  maturity: number;
  volume_per_month?: number | null;
  manual_effort_days?: number | null;
  is_gxp: boolean;
  department_id?: number | null;
}

export interface Application {
  id: number;
  name: string;
  vendor?: string | null;
  category?: string | null;
  has_api: boolean;
  criticality?: string | null;
  validated_gxp: boolean;
}

export interface DataSource {
  id: number;
  name: string;
  kind?: string | null;
  history_months?: number | null;
  volume?: string | null;
  quality_score: number;
  has_ground_truth: boolean;
  personal_data: boolean;
  owner?: string | null;
}

export const useInventory = <T>(kind: "processes" | "applications" | "datasources") =>
  useQuery({ queryKey: [kind], queryFn: () => get<T[]>(`/crossings/${kind}`) });

export const useAddToInventory = (kind: "applications" | "datasources") => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: Record<string, unknown>) => api.post(`/crossings/${kind}`, values),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [kind] }),
  });
};
