/** Suppression confirmée d'un dossier qui n'est jamais passé en comité. */
import { Dialog } from "@/components/Dialog";
import { ErrorState } from "@/components/ui";
import type { Opportunity } from "@/api/types";
import { useDeleteOpportunity } from "./queries";

export function DeleteOpportunity({
  opportunity,
  onClose,
  onDeleted,
}: {
  opportunity: Opportunity;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const remove = useDeleteOpportunity();
  return (
    <Dialog
      title="Supprimer cette opportunité ?"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={remove.isPending}
            onClick={() => remove.mutate(opportunity.id, { onSuccess: onDeleted })}
          >
            {remove.isPending ? "Suppression" : "Supprimer définitivement"}
          </button>
        </>
      }
    >
      <p>
        <strong>{opportunity.title}</strong> ({opportunity.code}) disparaît avec sa recommandation, ses
        indicateurs, ses coûts et ses bénéfices. Seule la trace dans le journal d'audit reste.
      </p>
      {remove.error && <ErrorState error={remove.error} />}
    </Dialog>
  );
}
