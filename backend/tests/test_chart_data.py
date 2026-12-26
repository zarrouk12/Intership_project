"""Les données qui alimentent les graphiques suivent les mêmes limites que les écrans."""
from __future__ import annotations

from tests.conftest import API


def test_la_carte_des_risques_reste_dans_le_departement(client, auth):
    direction = client.get(f"{API}/dashboards/direction", headers=auth("direction")).json()
    commercial = client.get(f"{API}/dashboards/department", headers=auth("resp_commercial")).json()

    tous = {risk["id"] for risk in direction["open_risks"]}
    visibles = {risk["id"] for risk in commercial["open_risks"]}
    assert visibles < tous

    siennes = {o["id"] for o in client.get(f"{API}/opportunities", headers=auth("resp_commercial")).json()}
    assert {risk["opportunity_id"] for risk in commercial["open_risks"]} <= siennes


def test_la_projection_financiere_demande_le_droit_financier(client, auth):
    sans_droit = client.get(f"{API}/dashboards/department", headers=auth("dsi")).json()
    avec_droit = client.get(f"{API}/dashboards/department", headers=auth("resp_commercial")).json()
    assert sans_droit["value"] is None
    assert avec_droit["value"]["capex_eur"] > 0


def test_les_releves_des_kpi_sont_chronologiques(client, auth):
    kpis = client.get(f"{API}/dashboards/kpis", headers=auth("direction")).json()
    dates = [[point["date"] for point in kpi["history"]] for kpi in kpis]
    assert any(dates)
    assert all(serie == sorted(serie) for serie in dates)


def test_la_liste_des_projets_porte_leurs_phases(client, auth):
    projets = client.get(f"{API}/projects", headers=auth("direction")).json()
    assert projets
    for projet in projets:
        ouvertes = [stage for stage in projet["stages"] if stage["start_date"]]
        for precedente, suivante in zip(ouvertes, ouvertes[1:], strict=False):
            assert precedente["end_date"] == suivante["start_date"]
