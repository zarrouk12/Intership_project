import { useQuery } from "@tanstack/react-query";

import { get } from "@/api/client";
import type { DepartmentDashboard, DirectionDashboard } from "@/api/types";

export const useDashboard = (enabled = true) =>
  useQuery({
    queryKey: ["dashboard"],
    queryFn: () => get<DirectionDashboard>("/dashboards/direction"),
    enabled,
  });

export const useDepartmentDashboard = (enabled = true) =>
  useQuery({
    queryKey: ["dashboard-department"],
    queryFn: () => get<DepartmentDashboard>("/dashboards/department"),
    enabled,
  });
