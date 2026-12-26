"""Circuit de décision : fiche projet, opportunité et phases d'un projet.

    fiche   brouillon -> soumis -> approuve | rejete | en_revision
                ^                                       |
                +------------- nouvelle version --------+

Le statut et la phase ne se saisissent jamais : ils résultent d'une de ces transitions.
"""
from __future__ import annotations

from app.core.errors import Conflict, Invalid
from app.domain.vocabulary import ApprovalDecision, DocumentStatus, OpportunityStatus, Phase, ProjectStatus

#: Décision du comité -> (statut de la fiche, statut de l'opportunité)
DECISIONS: dict[str, tuple[str, str]] = {
    ApprovalDecision.GO: (DocumentStatus.APPROVED, OpportunityStatus.APPROVED),
    ApprovalDecision.NO_GO: (DocumentStatus.REJECTED, OpportunityStatus.REJECTED),
    ApprovalDecision.REVISION: (DocumentStatus.IN_REVISION, OpportunityStatus.EVALUATED),
}

#: Décisions qui doivent être motivées.
NEEDS_COMMENT = {ApprovalDecision.NO_GO, ApprovalDecision.REVISION}

#: Statuts que l'instruction du dossier fait évoluer, avant toute décision.
INSTRUCTION = [OpportunityStatus.DRAFT, OpportunityStatus.EVALUATED, OpportunityStatus.BUSINESS_CASE]


def ensure_editable(document_status: str) -> None:
    if document_status == DocumentStatus.SUBMITTED:
        raise Conflict("La fiche attend la décision du comité : elle ne peut pas être modifiée.")
    if document_status == DocumentStatus.REJECTED:
        raise Conflict("Le comité a rejeté ce dossier : sa fiche est close.")


def ensure_submittable(document_status: str) -> None:
    ensure_editable(document_status)
    if document_status == DocumentStatus.APPROVED:
        raise Conflict("Cette fiche est déjà approuvée.")


def status_after_new_version(document_status: str) -> str:
    """Une fiche renvoyée en révision redevient un brouillon dès sa nouvelle version."""
    return DocumentStatus.DRAFT if document_status == DocumentStatus.IN_REVISION else document_status


def ensure_justified(decision: str, comment: str | None) -> None:
    if decision in NEEDS_COMMENT and not (comment or "").strip():
        raise Invalid("Un refus ou une demande de révision doit être motivé par un commentaire.")


def ensure_decidable(document_status: str) -> None:
    if document_status != DocumentStatus.SUBMITTED:
        raise Conflict("Cette fiche n'est pas soumise au comité : aucune décision n'est attendue.")


def instruction_status(current: str, *, scored: bool, costed: bool) -> str:
    """Avancement d'un dossier non soumis : brouillon, évalué, puis chiffré. Jamais de recul."""
    if current not in INSTRUCTION:
        return current
    reached = 2 if costed else 1 if scored else 0
    return INSTRUCTION[max(reached, INSTRUCTION.index(current))]


def next_phase(phase: str) -> str | None:
    index = Phase.ALL.index(phase) + 1
    return Phase.ALL[index] if index < len(Phase.ALL) else None


def phase_after_approval(phase: str) -> str:
    """Un accord du comité fait entrer le dossier en cadrage, sans jamais le faire reculer."""
    return Phase.FRAMING if phase == Phase.QUALIFICATION else phase


def ensure_gate_open(project_status: str, project_phase: str, stage_code: str, stage_name: str) -> None:
    """Une gate ne se franchit que sur la phase en cours d'un projet actif."""
    if project_status in ProjectStatus.CLOSED:
        raise Conflict("Le projet est clos : plus aucune gate ne peut être franchie.")
    if project_status == ProjectStatus.SUSPENDED:
        raise Conflict("Le projet est suspendu : reprenez-le avant de franchir une gate.")
    if stage_code == project_phase:
        return
    if stage_code in Phase.ALL and Phase.ALL.index(stage_code) < Phase.ALL.index(project_phase):
        raise Conflict(
            f"La phase « {stage_name} » est déjà franchie. "
            f"Le projet est en phase « {Phase.LABELS[project_phase]} »."
        )
    raise Conflict(
        f"La phase « {stage_name} » n'est pas encore atteinte. "
        f"Le projet est en phase « {Phase.LABELS[project_phase]} »."
    )


def opportunity_status_in_phase(phase: str) -> str:
    return OpportunityStatus.IN_POC if phase == Phase.POC else OpportunityStatus.APPROVED
