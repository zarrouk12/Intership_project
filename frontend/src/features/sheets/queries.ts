import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, get } from "@/api/client";
import type { Decision, ProjectSheet, SheetDocument, SheetDocumentDetail } from "@/api/types";
import { useAuth } from "@/features/auth/auth";
import { invalidatePortfolio } from "@/features/opportunities/queries";

export const useSheets = () => {
  const { can } = useAuth();
  return useQuery({
    queryKey: ["sheets"],
    queryFn: () => get<SheetDocument[]>("/sheets"),
    enabled: can("sheet.read"),
  });
};

export const useProjectSheet = (opportunityId?: number) =>
  useQuery({
    queryKey: ["sheet", opportunityId],
    queryFn: () => get<ProjectSheet>(`/sheets/opportunity/${opportunityId}/preview`),
    enabled: Boolean(opportunityId),
  });

/** Versions et décisions d'une fiche déjà enregistrée. */
export const useSheetDocument = (documentId?: number) =>
  useQuery({
    queryKey: ["sheet-document", documentId],
    queryFn: () => get<SheetDocumentDetail>(`/sheets/${documentId}`),
    enabled: Boolean(documentId),
  });

/** Le circuit touche la fiche, l'opportunité, le projet et les tableaux de bord. */
export function useInvalidateWorkflow() {
  const queryClient = useQueryClient();
  return async () => {
    invalidatePortfolio(queryClient);
    await Promise.all(
      ["sheet", "sheets", "sheet-document", "projects", "project"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
  };
}

export const useSubmitSheet = (opportunityId: number) => {
  const invalidate = useInvalidateWorkflow();
  return useMutation({
    mutationFn: (summary: string) =>
      api.post(`/sheets/opportunity/${opportunityId}/submit`, { change_summary: summary.trim() || null }),
    onSuccess: invalidate,
  });
};

export const useDecideSheet = (documentId?: number) => {
  const invalidate = useInvalidateWorkflow();
  return useMutation({
    mutationFn: (payload: { decision: Decision; comment: string | null }) =>
      api.post(`/sheets/${documentId}/approvals`, payload),
    onSuccess: invalidate,
  });
};
