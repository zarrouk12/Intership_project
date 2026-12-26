import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, get } from "@/api/client";
import type { Decision, Issue, Milestone, ProjectListItem, ProjectDetail, Task } from "@/api/types";
import { useInvalidateWorkflow } from "@/features/sheets/queries";

export const useProjects = () =>
  useQuery({ queryKey: ["projects"], queryFn: () => get<ProjectListItem[]>("/projects") });

export const useProject = (id: number) =>
  useQuery({ queryKey: ["project", id], queryFn: () => get<ProjectDetail>(`/projects/${id}`) });

export const useMilestones = (id: number) =>
  useQuery({ queryKey: ["project", id, "milestones"], queryFn: () => get<Milestone[]>(`/projects/${id}/milestones`) });

export const useTasks = (id: number) =>
  useQuery({ queryKey: ["project", id, "tasks"], queryFn: () => get<Task[]>(`/projects/${id}/tasks`) });

export const useIssues = (id: number) =>
  useQuery({ queryKey: ["project", id, "issues"], queryFn: () => get<Issue[]>(`/projects/${id}/issues`) });

export const usePassGate = (id: number) => {
  const invalidate = useInvalidateWorkflow();
  return useMutation({
    mutationFn: (payload: { stage_code: string; decision: Decision; comment: string | null }) =>
      api.post(`/projects/${id}/gate`, payload),
    onSuccess: invalidate,
  });
};

export type Collection = "risks" | "milestones" | "tasks" | "issues";

/** Ajoute ou modifie un élément de suivi, puis relit le projet entier. */
export const useSaveItem = (projectId: number, collection: Collection) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: { id?: number } & Record<string, unknown>) => {
      if (id) await api.patch(`/projects/${collection}/${id}`, values);
      else await api.post(`/projects/${collection}`, { project_id: projectId, ...values });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-department"] });
    },
  });
};
