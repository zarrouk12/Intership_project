import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, get } from "@/api/client";
import type { Department, Organization, RoleSummary, Site, UserDetail, UserSummary } from "@/api/types";

export const useSites = (enabled = true) =>
  useQuery({
    queryKey: ["sites"],
    queryFn: () => get<Site[]>("/org/sites"),
    enabled,
    staleTime: 10 * 60 * 1000,
  });

export const useDepartments = (enabled = true) =>
  useQuery({
    queryKey: ["departments"],
    queryFn: () => get<Department[]>("/org/departments"),
    enabled,
    staleTime: 10 * 60 * 1000,
  });

export const useOrganization = (enabled = true) =>
  useQuery({
    queryKey: ["organization"],
    queryFn: () => get<Organization>("/org/organization"),
    enabled,
    staleTime: 10 * 60 * 1000,
  });

export const useUsers = (enabled = true) =>
  useQuery({ queryKey: ["users"], queryFn: () => get<UserSummary[]>("/org/users"), enabled });

export const useRoles = (enabled = true) =>
  useQuery({ queryKey: ["roles"], queryFn: () => get<RoleSummary[]>("/org/roles"), enabled });

export const usePermissionCatalog = (enabled = true) =>
  useQuery({
    queryKey: ["permission-catalog"],
    queryFn: () => get<{ code: string; label: string; module?: string | null; group?: string | null }[]>(
      "/org/permissions",
    ),
    enabled,
    staleTime: 30 * 60 * 1000,
  });

function invalidateAdmin(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["users"] });
  queryClient.invalidateQueries({ queryKey: ["roles"] });
}

export const useCreateUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const { data } = await api.post<UserDetail>("/org/users", payload);
      return data;
    },
    onSuccess: () => invalidateAdmin(queryClient),
  });
};

export const useUpdateUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...payload }: { id: number } & Record<string, unknown>) => {
      const { data } = await api.patch<UserDetail>(`/org/users/${id}`, payload);
      return data;
    },
    onSuccess: () => invalidateAdmin(queryClient),
  });
};

export const useCreateRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const { data } = await api.post<RoleSummary>("/org/roles", payload);
      return data;
    },
    onSuccess: () => invalidateAdmin(queryClient),
  });
};

export const useCreateSite = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const { data } = await api.post<Site>("/org/sites", payload);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sites"] }),
  });
};

export const useCreateDepartment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const { data } = await api.post<Department>("/org/departments", payload);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["departments"] }),
  });
};

export const useAuditLog = (enabled = true, limit = 60) =>
  useQuery({
    queryKey: ["audit-log", limit],
    queryFn: () =>
      get<
        {
          id: number;
          user_email?: string | null;
          action: string;
          entity_type: string;
          entity_label?: string | null;
          old_value?: Record<string, unknown> | null;
          new_value?: Record<string, unknown> | null;
          created_at: string;
        }[]
      >("/admin/audit-logs", { limit }),
    enabled,
  });
