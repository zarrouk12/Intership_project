"""Vocabulaire métier : phases, statuts, types de solution, niveaux de risque.

Les valeurs sont stockées en texte ; la base les contraint et les schémas les valident.
"""
from __future__ import annotations


class AIType:
    CLASSIC = "ia_classique"
    COMPUTER_VISION = "computer_vision"
    NLP = "nlp"
    GENERATIVE = "generative"
    AGENTIC = "agentique"
    BI = "bi"
    RPA = "rpa"
    PROCESS = "amelioration_processus"

    ALL = [CLASSIC, COMPUTER_VISION, NLP, GENERATIVE, AGENTIC, BI, RPA, PROCESS]
    LABELS = {
        CLASSIC: "IA classique",
        COMPUTER_VISION: "Computer Vision",
        NLP: "NLP",
        GENERATIVE: "Générative",
        AGENTIC: "Agentique",
        BI: "BI / Analytique",
        RPA: "RPA",
        PROCESS: "Amélioration processus",
    }


class Phase:
    """Phases du funnel TOGAF : opportunite -> production."""

    QUALIFICATION = "qualification"
    FRAMING = "cadrage"
    POC = "poc"
    PILOT = "pilote"
    PRODUCTION = "production"

    ALL = [QUALIFICATION, FRAMING, POC, PILOT, PRODUCTION]
    LABELS = {
        QUALIFICATION: "Qualification",
        FRAMING: "Cadrage / Business case",
        POC: "POC",
        PILOT: "Pilote",
        PRODUCTION: "En production",
    }


class OpportunityStatus:
    DRAFT = "brouillon"
    EVALUATED = "evalue"
    BUSINESS_CASE = "business_case"
    APPROVED = "approuve"
    IN_POC = "en_poc"
    REJECTED = "rejete"
    ON_HOLD = "en_attente"

    ALL = [DRAFT, EVALUATED, BUSINESS_CASE, APPROVED, IN_POC, REJECTED, ON_HOLD]


class ProjectStatus:
    ACTIVE = "actif"
    SUSPENDED = "suspendu"
    RUNNING = "en_run"
    DONE = "termine"
    STOPPED = "arrete"

    ALL = [ACTIVE, SUSPENDED, RUNNING, DONE, STOPPED]
    CLOSED = {DONE, STOPPED}


class DocumentStatus:
    DRAFT = "brouillon"
    SUBMITTED = "soumis"
    APPROVED = "approuve"
    REJECTED = "rejete"
    IN_REVISION = "en_revision"

    ALL = [DRAFT, SUBMITTED, APPROVED, REJECTED, IN_REVISION]


class ReadinessAxis:
    TECHNICAL = "technique"
    BUSINESS = "metier"

    ALL = [TECHNICAL, BUSINESS]


class RiskLevel:
    LOW = "faible"
    MODERATE = "modere"
    HIGH = "eleve"
    CRITICAL = "critique"

    ALL = [LOW, MODERATE, HIGH, CRITICAL]

    @staticmethod
    def from_score(score: int) -> str:
        if score >= 16:
            return RiskLevel.CRITICAL
        if score >= 10:
            return RiskLevel.HIGH
        if score >= 5:
            return RiskLevel.MODERATE
        return RiskLevel.LOW


class DependencyKind:
    DATA = "data"
    PROCESS = "process"
    KPI = "kpi"
    APPLICATION = "application"
    ORGANIZATION = "organisation"

    ALL = [DATA, PROCESS, KPI, APPLICATION, ORGANIZATION]


class ApprovalDecision:
    PENDING = "en_attente"
    GO = "go"
    NO_GO = "no_go"
    REVISION = "revision"

    ALL = [PENDING, GO, NO_GO, REVISION]
