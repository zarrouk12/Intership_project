import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, get } from "@/api/client";
import type { Notification } from "@/api/types";

const KEY = ["notifications"];

export const useNotifications = () =>
  useQuery({
    queryKey: KEY,
    queryFn: () => get<Notification[]>("/admin/notifications"),
    refetchInterval: 60 * 1000,
  });

/** Marque une notification comme lue, ou toutes si aucun identifiant n'est donné. */
export const useMarkRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id?: number) =>
      api.post(id ? `/admin/notifications/${id}/read` : "/admin/notifications/read"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
};
