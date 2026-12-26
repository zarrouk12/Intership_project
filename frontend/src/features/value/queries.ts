import { useQuery } from "@tanstack/react-query";

import { get } from "@/api/client";
import type { ValueDashboard } from "@/api/types";

export const useValueDashboard = () =>
  useQuery({ queryKey: ["value-dashboard"], queryFn: () => get<ValueDashboard>("/value/dashboard") });
