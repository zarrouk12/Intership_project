"""Failles constatées lors de l'audit : chacune a été reproduite avant d'être corrigée."""
from __future__ import annotations

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.models.opportunity import Opportunity
from app.models.rbac import Role, User
from tests.conftest import API, PASSWORD

XSS = "<img src=x onerror=alert(1)>"


@pytest.fixture
def hors_perimetre(client, auth):
    """Une opportunité de Production, étrangère au Commercial et à la R&D."""
    toutes = client.get(f"{API}/opportunities", headers=auth("direction")).json()
    return next(o for o in toutes if o["department_name"] == "Production")


@pytest.fixture
def brouillon(client, auth, departments):
    crees = []

    def _creer(**champs):
        payload = {"title": "Essai de sécurité", "department_id": departments["COM"].id, **champs}
        reponse = client.post(f"{API}/opportunities", json=payload, headers=auth("resp_commercial"))
        assert reponse.status_code == 201, reponse.text
        crees.append(reponse.json()["id"])
        return reponse.json()

    yield _creer
    for identifiant in crees:
        client.delete(f"{API}/opportunities/{identifiant}", headers=auth("plateforme"))


# ------------------------------------------------------------------------------ comptes
def test_un_admin_entreprise_ne_touche_pas_au_superutilisateur(client, auth, db):
    cible = db.scalar(select(User).where(User.is_superuser.is_(True)))
    for payload in ({"password": "prise-de-controle"}, {"is_active": False}, {"full_name": "X"}):
        reponse = client.patch(
            f"{API}/org/users/{cible.id}", json=payload, headers=auth("admin_entreprise")
        )
        assert reponse.status_code == 403, payload


def test_nul_ne_modifie_ses_propres_roles(client, auth):
    moi = client.get(f"{API}/auth/me", headers=auth("admin_entreprise")).json()
    reponse = client.patch(
        f"{API}/org/users/{moi['id']}",
        json={"role_codes": ["admin_entreprise", "direction"]},
        headers=auth("admin_entreprise"),
    )
    assert reponse.status_code == 403


def test_nul_ne_modifie_un_role_qu_il_porte(client, auth, db, demo_org):
    admin = db.scalar(select(User).where(User.email == "admin.entreprise@medicacom.com"))
    role = Role(organization_id=demo_org.id, code="role_porte", label="Porté", scope_level="organization")
    admin.roles.append(role)
    db.commit()
    try:
        reponse = client.patch(
            f"{API}/org/roles/{role.id}",
            json={"permission_codes": ["finance.validate"]},
            headers=auth("admin_entreprise"),
        )
        assert reponse.status_code == 403
    finally:
        admin.roles.remove(role)
        db.delete(role)
        db.commit()


# ---------------------------------------------------------------------------- périmètre
@pytest.mark.parametrize("suffixe", ["preview", "export?format=html", "export?format=json"])
def test_la_fiche_d_un_autre_departement_est_introuvable(client, auth, hors_perimetre, suffixe):
    url = f"{API}/sheets/opportunity/{hors_perimetre['id']}/{suffixe}"
    assert client.get(url, headers=auth("contributeur")).status_code == 404
    assert client.get(url, headers=auth("direction")).status_code == 200


def test_on_ne_genere_pas_la_fiche_d_un_autre_departement(client, auth, hors_perimetre):
    for action in ("generate", "submit"):
        reponse = client.post(
            f"{API}/sheets/opportunity/{hors_perimetre['id']}/{action}",
            json={},
            headers=auth("resp_commercial"),
        )
        assert reponse.status_code == 403, action


def test_le_chiffrage_est_retire_sans_droit_financier(client, auth):
    mienne = client.get(f"{API}/opportunities", headers=auth("contributeur")).json()[0]
    fiche = client.get(
        f"{API}/sheets/opportunity/{mienne['id']}/preview", headers=auth("contributeur")
    ).json()
    assert fiche["business_case"] is None
    assert fiche["costs"] == [] and fiche["benefits"] == []


@pytest.mark.parametrize(
    "chemin",
    [
        "/value/costs",
        "/value/benefits",
        "/value/measurements",
        "/opportunities/matrix",
        "/projects/risks/all",
        "/crossings/kpis",
        "/dashboards/kpis",
        "/sheets",
    ],
)
def test_les_listes_sont_bornees_au_perimetre(client, auth, chemin):
    """Un responsable Qualité voit moins que la Direction, jamais autant."""
    restreint = client.get(f"{API}{chemin}", headers=auth("resp_production"))
    complet = client.get(f"{API}{chemin}", headers=auth("direction"))
    assert restreint.status_code == complet.status_code == 200
    assert len(restreint.json()) < len(complet.json())


def test_la_valeur_est_bornee_au_perimetre(client, auth, hors_perimetre):
    tableau = client.get(f"{API}/value/dashboard", headers=auth("resp_commercial")).json()
    assert {ligne["department"] for ligne in tableau["by_department"]} == {"Commercial"}
    cas = client.get(
        f"{API}/value/business-case/{hors_perimetre['id']}", headers=auth("resp_commercial")
    )
    assert cas.status_code == 404


@pytest.mark.parametrize("detail", ["", "/milestones", "/tasks", "/issues"])
def test_un_projet_d_un_autre_departement_est_introuvable(client, auth, departments, detail):
    projets = client.get(f"{API}/projects", headers=auth("direction")).json()
    etranger = next(p for p in projets if p["department_id"] == departments["PRD"].id)
    reponse = client.get(f"{API}/projects/{etranger['id']}{detail}", headers=auth("resp_commercial"))
    assert reponse.status_code == 404


def test_le_graphe_masque_les_scores_hors_perimetre(client, auth):
    graphe = client.get(f"{API}/crossings/graph", headers=auth("resp_commercial")).json()
    visibles = {o["id"] for o in client.get(f"{API}/opportunities", headers=auth("resp_commercial")).json()}
    assert len(graphe["nodes"]) > len(visibles)
    for noeud in graphe["nodes"]:
        assert (noeud["priority_score"] is not None) == (noeud["id"] in visibles)


# ------------------------------------------------------------------------------- comité
@pytest.mark.parametrize("champ", [{"status": "approuve"}, {"phase": "production"}, {"phase": "banana"}])
def test_on_ne_s_auto_approuve_pas(client, auth, departments, brouillon, champ):
    creation = client.post(
        f"{API}/opportunities",
        json={"title": "Passage en force", "department_id": departments["COM"].id, **champ},
        headers=auth("resp_commercial"),
    )
    assert creation.status_code == 422
    reponse = client.patch(
        f"{API}/opportunities/{brouillon()['id']}", json=champ, headers=auth("resp_commercial")
    )
    assert reponse.status_code == 422


# -------------------------------------------------------------------------------- export
def test_l_export_html_echappe_les_saisies(client, auth, brouillon):
    cree = brouillon(title=f"Titre {XSS}", as_is_context=XSS)
    reponse = client.get(
        f"{API}/sheets/opportunity/{cree['id']}/export?format=html", headers=auth("resp_commercial")
    )
    assert XSS not in reponse.text
    assert "&lt;img" in reponse.text
    assert "default-src 'none'" in reponse.headers["content-security-policy"]


# ----------------------------------------------------------------------------- intégrité
def test_un_code_n_est_jamais_reutilise(client, auth, brouillon):
    premier, second = brouillon(), brouillon()
    client.delete(f"{API}/opportunities/{premier['id']}", headers=auth("resp_commercial"))
    client.delete(f"{API}/opportunities/{second['id']}", headers=auth("resp_commercial"))
    assert brouillon()["code"] not in {premier["code"], second["code"]}


@pytest.mark.parametrize("champ", ["department_id", "site_id", "process_id"])
def test_une_reference_inconnue_est_refusee_proprement(client, auth, champ):
    reponse = client.post(
        f"{API}/opportunities", json={"title": "Orpheline", champ: 999999}, headers=auth("plateforme")
    )
    assert reponse.status_code == 404


def test_un_intitule_nul_est_refuse(client, auth, brouillon):
    reponse = client.patch(
        f"{API}/opportunities/{brouillon()['id']}", json={"title": None}, headers=auth("resp_commercial")
    )
    assert reponse.status_code == 422


def test_une_reference_d_un_autre_tenant_est_refusee(client, auth, other_organization):
    etranger = other_organization["department"].id
    for chemin, payload in [
        ("/opportunities", {"title": "Fuite", "department_id": etranger}),
        ("/projects", {"name": "Fuite", "department_id": etranger}),
        ("/crossings/processes", {"code": "X", "name": "Fuite", "department_id": etranger}),
        ("/crossings/kpis", {"code": "X", "name": "Fuite", "department_id": etranger}),
    ]:
        reponse = client.post(f"{API}{chemin}", json=payload, headers=auth("plateforme"))
        assert reponse.status_code == 404, chemin


# ------------------------------------------------------------------------------ sessions
def _connexion(client, email="audit@medicacom.com", password=PASSWORD):
    return client.post(f"{API}/auth/login", json={"email": email, "password": password})


def test_la_session_tient_dans_un_cookie_inaccessible_au_script(client):
    reponse = _connexion(client)
    entete = reponse.headers["set-cookie"].lower()
    assert "httponly" in entete and "samesite=strict" in entete
    assert "access_token" not in reponse.json()
    assert client.get(f"{API}/auth/me").status_code == 200


def test_une_ecriture_par_cookie_exige_l_entete_anti_csrf(client):
    _connexion(client, "admin.entreprise@medicacom.com")
    payload = {"description": "Laboratoire pharmaceutique"}
    assert client.patch(f"{API}/org/organization", json=payload).status_code == 403
    avec = client.patch(
        f"{API}/org/organization", json=payload, headers={"X-Requested-With": "medicacom"}
    )
    assert avec.status_code == 200


def test_la_deconnexion_ferme_la_session(client):
    _connexion(client)
    client.post(f"{API}/auth/logout", headers={"X-Requested-With": "medicacom"})
    assert client.get(f"{API}/auth/me").status_code == 401


def test_changer_de_mot_de_passe_revoque_les_autres_sessions(client, db):
    email = "c.lambert@medicacom.com"
    jeton = client.post(f"{API}/auth/token", data={"username": email, "password": PASSWORD}).json()
    entete = {"Authorization": f"Bearer {jeton['access_token']}"}
    nouveau = "nouveau-mot-de-passe"
    changement = client.post(
        f"{API}/auth/password",
        json={"current_password": PASSWORD, "new_password": nouveau},
        headers=entete,
    )
    try:
        assert changement.status_code == 200
        client.cookies.clear()
        assert client.get(f"{API}/auth/me", headers=entete).status_code == 401
    finally:
        from app.core.security import hash_password

        db.expire_all()
        db.scalar(select(User).where(User.email == email)).hashed_password = hash_password(PASSWORD)
        db.commit()


# ----------------------------------------------------------------------------- connexion
@pytest.fixture
def sans_tentatives(db):
    from sqlalchemy import delete

    from app.models.governance import LoginAttempt

    def _vider():
        db.execute(delete(LoginAttempt))
        db.commit()

    _vider()
    yield
    _vider()


def test_les_echecs_repetes_sont_freines_et_traces(client, auth, sans_tentatives):
    email = "n.hamdi@medicacom.com"
    codes = [_connexion(client, email, "faux-mot-de-passe").status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]
    bloque = _connexion(client, email)
    assert bloque.status_code == 429 and int(bloque.headers["retry-after"]) > 0
    # Le blocage vise ce compte depuis cette adresse, pas toute l'organisation.
    assert _connexion(client, "y.benali@medicacom.com").status_code == 200
    journal = client.get(f"{API}/admin/audit-logs?action=login_failed", headers=auth("auditeur")).json()
    assert any(e["entity_label"] == email for e in journal)


def test_une_adresse_transmise_par_un_client_non_fiable_est_ignoree(client, sans_tentatives):
    codes = [
        client.post(
            f"{API}/auth/login",
            json={"email": "n.hamdi@medicacom.com", "password": "faux-mot-de-passe"},
            headers={"X-Forwarded-For": f"10.0.0.{i}"},
        ).status_code
        for i in range(6)
    ]
    assert codes[-1] == 429


# ------------------------------------------------------------------------- configuration
def test_l_aide_exige_un_mode_demonstration_explicite(client, monkeypatch):
    monkeypatch.setattr(settings, "DEMO_MODE", False)
    assert client.get(f"{API}/auth/demo-accounts").status_code == 404


def test_l_aide_ne_liste_que_l_organisation_de_demonstration(client, other_organization):
    comptes = client.get(f"{API}/auth/demo-accounts").json()["accounts"]
    assert "admin@pharmatest-demo.com" not in {c["email"] for c in comptes}


@pytest.mark.parametrize("cle", ["", "courte", "change-me-in-production-please-use-a-long-random-string"])
def test_la_production_refuse_une_cle_faible(cle):
    from app.core.config import Settings

    with pytest.raises(ValueError):
        Settings(_env_file=None, ENVIRONMENT="production", SECRET_KEY=cle)


def test_la_production_est_le_defaut(monkeypatch):
    from app.core.config import Settings

    monkeypatch.delenv("ENVIRONMENT")
    monkeypatch.delenv("DEMO_MODE")
    config = Settings(_env_file=None, SECRET_KEY="k" * 48)
    assert not config.is_development and not config.DEMO_MODE


# -------------------------------------------------------------------------- transactions
def test_l_ecriture_est_validee_avant_la_reponse(client, auth, brouillon, db):
    """Une réponse 2xx garantit que la donnée est déjà en base."""
    cree = brouillon()
    db.expire_all()
    assert db.scalar(select(Opportunity.id).where(Opportunity.id == cree["id"])) == cree["id"]


# ------------------------------------------------------------------------- notifications
def test_on_ne_lit_que_ses_propres_notifications(client, auth, db):
    from app.models.governance import Notification

    notification = db.scalar(select(Notification).where(Notification.user_id.is_not(None)))
    url = f"{API}/admin/notifications/{notification.id}/read"
    assert client.post(url, headers=auth("finance")).status_code == 404
