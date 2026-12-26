"""Circuit de décision : soumission, comité, projet, gates et notifications."""
from __future__ import annotations

import pytest
from sqlalchemy import delete, select

from app.models.governance import Notification
from app.models.opportunity import Opportunity
from app.models.project import Project
from tests.conftest import API


@pytest.fixture
def dossier(client, auth, departments, db):
    """Une opportunité Commercial neuve, retirée de la base quel que soit son avancement."""
    cree = client.post(
        f"{API}/opportunities",
        json={"title": "Dossier de comité", "department_id": departments["COM"].id, "impact_business": 60},
        headers=auth("resp_commercial"),
    ).json()
    yield cree
    db.execute(delete(Project).where(Project.opportunity_id == cree["id"]))
    db.execute(delete(Opportunity).where(Opportunity.id == cree["id"]))
    db.execute(delete(Notification).where(Notification.entity_id == cree["id"]))
    db.commit()


@pytest.fixture
def soumettre(client, auth, dossier):
    def _soumettre():
        reponse = client.post(
            f"{API}/sheets/opportunity/{dossier['id']}/submit", json={}, headers=auth("resp_commercial")
        )
        assert reponse.status_code == 201, reponse.text
        return reponse.json()

    return _soumettre


@pytest.fixture
def decider(client, auth):
    def _decider(document_id, decision, comment=None, role="direction"):
        return client.post(
            f"{API}/sheets/{document_id}/approvals",
            json={"decision": decision, "comment": comment},
            headers=auth(role),
        )

    return _decider


def _opportunite(client, auth, identifiant):
    return client.get(f"{API}/opportunities/{identifiant}", headers=auth("direction")).json()


def test_le_statut_suit_l_instruction(client, auth, dossier, departments):
    assert dossier["status"] == "evalue"
    client.post(
        f"{API}/value/costs",
        json={"label": "Licence", "amount_eur": 1000, "opportunity_id": dossier["id"]},
        headers=auth("finance"),
    )
    assert _opportunite(client, auth, dossier["id"])["status"] == "business_case"


def test_soumettre_fige_une_version_et_previent_le_comite(client, auth, dossier, soumettre):
    fiche = soumettre()
    assert fiche["status"] == "soumis" and fiche["current_version"] == 1
    assert _opportunite(client, auth, dossier["id"])["status"] == "en_attente"

    recues = client.get(f"{API}/admin/notifications", headers=auth("direction")).json()
    assert any(n["entity_id"] == dossier["id"] and not n["is_read"] for n in recues)
    # Le versionnement s'arrête tant que le comité n'a pas tranché.
    for action in ("generate", "submit"):
        refus = client.post(
            f"{API}/sheets/opportunity/{dossier['id']}/{action}", json={}, headers=auth("resp_commercial")
        )
        assert refus.status_code == 409


def test_un_accord_ouvre_le_projet_et_previent_l_auteur(client, auth, dossier, soumettre, decider):
    fiche = soumettre()
    decision = decider(fiche["id"], "go")
    assert decision.status_code == 201, decision.text
    assert decision.json()["version_number"] == 1
    assert decision.json()["approver_name"] and decision.json()["decided_on"]

    apres = _opportunite(client, auth, dossier["id"])
    assert (apres["status"], apres["phase"]) == ("approuve", "cadrage")
    projet = next(
        p for p in client.get(f"{API}/projects", headers=auth("direction")).json()
        if p["opportunity_id"] == dossier["id"]
    )
    phases = client.get(f"{API}/projects/{projet['id']}", headers=auth("direction")).json()["stages"]
    assert [(p["code"], p["status"]) for p in phases][:3] == [
        ("qualification", "termine"), ("cadrage", "en_cours"), ("poc", "a_faire"),
    ]
    recues = client.get(f"{API}/admin/notifications", headers=auth("resp_commercial")).json()
    assert recues[0]["title"] == "Fiche approuvée par le comité"
    assert decider(fiche["id"], "go").status_code == 409


def test_une_revision_exige_un_motif_puis_rouvre_la_fiche(client, auth, dossier, soumettre, decider):
    fiche = soumettre()
    assert decider(fiche["id"], "revision").status_code == 422
    assert decider(fiche["id"], "revision", "Préciser les gains").status_code == 201
    assert _opportunite(client, auth, dossier["id"])["status"] == "evalue"

    seconde = soumettre()
    assert seconde["current_version"] == 2
    assert [a["decision"] for a in seconde["approvals"]] == ["revision", "en_attente"]


def test_un_refus_clot_le_dossier(client, auth, dossier, soumettre, decider):
    fiche = soumettre()
    assert decider(fiche["id"], "no_go", "Hors stratégie").status_code == 201
    assert _opportunite(client, auth, dossier["id"])["status"] == "rejete"
    reprise = client.post(
        f"{API}/sheets/opportunity/{dossier['id']}/submit", json={}, headers=auth("resp_commercial")
    )
    assert reprise.status_code == 409


def test_seul_le_comite_decide(dossier, soumettre, decider):
    fiche = soumettre()
    for role in ("resp_commercial", "contributeur", "pmo"):
        assert decider(fiche["id"], "go", role=role).status_code == 403


def test_un_dossier_passe_en_comite_ne_se_supprime_plus(client, auth, dossier, soumettre):
    soumettre()
    reponse = client.delete(f"{API}/opportunities/{dossier['id']}", headers=auth("resp_commercial"))
    assert reponse.status_code == 409


def test_pas_de_projet_sans_accord_du_comite(client, auth, dossier):
    reponse = client.post(
        f"{API}/projects", json={"name": "Contournement", "opportunity_id": dossier["id"]}, headers=auth("pmo")
    )
    assert reponse.status_code == 409


# -------------------------------------------------------------------------------- gates
def _gate(client, auth, projet, phase, decision, comment=None):
    return client.post(
        f"{API}/projects/{projet}/gate",
        json={"stage_code": phase, "decision": decision, "comment": comment},
        headers=auth("direction"),
    )


@pytest.fixture
def projet(client, auth, dossier, soumettre, decider):
    decider(soumettre()["id"], "go")
    return next(
        p["id"] for p in client.get(f"{API}/projects", headers=auth("direction")).json()
        if p["opportunity_id"] == dossier["id"]
    )


def test_une_gate_fait_avancer_le_projet_et_l_opportunite(client, auth, dossier, projet):
    assert _gate(client, auth, projet, "poc", "go").status_code == 409
    assert _gate(client, auth, projet, "cadrage", "go").json()["phase"] == "poc"
    apres = _opportunite(client, auth, dossier["id"])
    assert (apres["phase"], apres["status"]) == ("poc", "en_poc")
    assert _gate(client, auth, projet, "cadrage", "go").status_code == 409

    for phase in ("poc", "pilote", "production"):
        dernier = _gate(client, auth, projet, phase, "go")
        assert dernier.status_code == 200
    assert dernier.json()["status"] == "termine"
    assert _gate(client, auth, projet, "production", "go").status_code == 409


def test_un_no_go_arrete_le_projet(client, auth, dossier, projet):
    assert _gate(client, auth, projet, "cadrage", "no_go").status_code == 422
    assert _gate(client, auth, projet, "cadrage", "no_go", "Budget retiré").json()["status"] == "arrete"
    assert _opportunite(client, auth, dossier["id"])["status"] == "rejete"


def test_une_phase_ne_nait_pas_franchie(client, auth, projet):
    reponse = client.post(
        f"{API}/projects/stages",
        json={"project_id": projet, "code": "poc", "name": "POC", "gate_passed": True},
        headers=auth("pmo"),
    )
    assert reponse.status_code == 422


# ------------------------------------------------------------------------- notifications
def test_acquitter_toutes_ses_notifications(client, auth, dossier, soumettre):
    soumettre()
    toutes = client.post(f"{API}/admin/notifications/read", headers=auth("direction")).json()
    assert toutes and all(n["is_read"] for n in toutes)


# -------------------------------------------------------------------------- pondérations
def test_les_ponderations_retenues_servent_aux_saisies_suivantes(client, auth, dossier, db):
    poids = {"weights": {"impact_business": 1, "impact_financial": 0, "feasibility": 0,
                         "alignment": 0, "readiness": 0, "synergies": 0}}
    client.post(f"{API}/opportunities/prioritize", json=poids, headers=auth("direction"))
    try:
        modifie = client.patch(
            f"{API}/opportunities/{dossier['id']}", json={"impact_business": 80}, headers=auth("resp_commercial")
        ).json()
        assert modifie["priority_score"] == pytest.approx(80 - 0.6)
        assert "1,00 × impact métier" in modifie["score_explanation"]["formula"]
    finally:
        client.post(f"{API}/opportunities/prioritize", json={}, headers=auth("direction"))


def test_les_projets_du_jeu_de_demonstration_suivent_leur_opportunite(db):
    ecarts = db.execute(
        select(Project.code).join(Opportunity, Opportunity.id == Project.opportunity_id)
        .where(Project.phase != Opportunity.phase)
    ).all()
    assert not ecarts


def test_franchir_une_gate_fait_avancer_le_projet(client, auth, projet):
    """Deux phases franchies sur cinq (qualification, cadrage) : 40 %."""
    phase = client.get(f"{API}/projects/{projet}", headers=auth("direction")).json()["phase"]
    reponse = _gate(client, auth, projet, phase, "go")
    assert reponse.status_code == 200, reponse.text
    assert reponse.json()["progress"] == 40
