"""M6 - Croisements interservices : référentiels, dépendances, doublons."""
from __future__ import annotations

from fastapi import APIRouter, Query

from app.api.deps import Ctx, allow
from app.models.architecture import KPI, Application, DataSource, Process
from app.models.opportunity import Dependency
from app.schemas.architecture import (
    ApplicationCreate,
    ApplicationOut,
    DataSourceCreate,
    DataSourceOut,
    KPICreate,
    KPIOut,
    KPIUpdate,
    ProcessCreate,
    ProcessOut,
)
from app.schemas.opportunity import DependencyCreate, DependencyOut, DuplicatePair
from app.services import architecture

router = APIRouter(prefix="/crossings", tags=["M6 - Croisements interservices"])

READ, MANAGE = allow("architecture.read"), allow("architecture.manage")


@router.get("/processes", response_model=list[ProcessOut], dependencies=READ, summary="Lister les processus")
def list_processes(ctx: Ctx) -> list[Process]:
    return architecture.list_all(ctx, Process)


@router.post("/processes", response_model=ProcessOut, status_code=201, dependencies=MANAGE,
             summary="Créer un processus")
def create_process(payload: ProcessCreate, ctx: Ctx) -> Process:
    return architecture.create_asset(ctx, Process, payload.model_dump())


@router.get("/applications", response_model=list[ApplicationOut], dependencies=READ,
            summary="Lister les applications")
def list_applications(ctx: Ctx) -> list[Application]:
    return architecture.list_all(ctx, Application)


@router.post("/applications", response_model=ApplicationOut, status_code=201, dependencies=MANAGE,
             summary="Créer une application")
def create_application(payload: ApplicationCreate, ctx: Ctx) -> Application:
    return architecture.create_asset(ctx, Application, payload.model_dump())


@router.get("/datasources", response_model=list[DataSourceOut], dependencies=allow("data.read"),
            summary="Lister les sources de données")
def list_datasources(ctx: Ctx) -> list[DataSource]:
    return architecture.list_all(ctx, DataSource)


@router.post("/datasources", response_model=DataSourceOut, status_code=201, dependencies=allow("data.manage"),
             summary="Créer une source de données")
def create_datasource(payload: DataSourceCreate, ctx: Ctx) -> DataSource:
    return architecture.create_asset(ctx, DataSource, payload.model_dump())


@router.get("/kpis", response_model=list[KPIOut], dependencies=allow("finance.read"), summary="Lister les KPI")
def list_kpis(ctx: Ctx, opportunity_id: int | None = None, department_id: int | None = None) -> list[KPI]:
    return architecture.list_kpis(ctx, opportunity_id, department_id)


@router.post("/kpis", response_model=KPIOut, status_code=201, dependencies=allow("finance.manage"),
             summary="Créer un KPI")
def create_kpi(payload: KPICreate, ctx: Ctx) -> KPI:
    return architecture.create_kpi(ctx, payload.model_dump())


@router.patch("/kpis/{kpi_id}", response_model=KPIOut, dependencies=allow("finance.manage"),
              summary="Modifier un KPI")
def update_kpi(kpi_id: int, payload: KPIUpdate, ctx: Ctx) -> KPI:
    return architecture.update_kpi(ctx, kpi_id, payload.model_dump(exclude_unset=True))


@router.get("/dependencies", response_model=list[DependencyOut], dependencies=READ,
            summary="Dépendances interservices, lisibles par toute l'organisation")
def list_dependencies(ctx: Ctx, opportunity_id: int | None = None) -> list[Dependency]:
    return architecture.list_dependencies(ctx, opportunity_id)


@router.post("/dependencies", response_model=DependencyOut, status_code=201, dependencies=MANAGE,
             summary="Déclarer une dépendance")
def create_dependency(payload: DependencyCreate, ctx: Ctx) -> Dependency:
    return architecture.create_dependency(ctx, payload.model_dump())


@router.delete("/dependencies/{dependency_id}", status_code=204, dependencies=MANAGE,
               summary="Supprimer une dépendance")
def delete_dependency(dependency_id: int, ctx: Ctx) -> None:
    architecture.delete_dependency(ctx, dependency_id)


@router.get("/graph", dependencies=READ, summary="Graphe des dépendances du portefeuille")
def graph(ctx: Ctx) -> dict:
    return architecture.graph(ctx)


@router.get("/duplicates", response_model=list[DuplicatePair], dependencies=READ,
            summary="Doublons et synergies entre opportunités")
def duplicates(ctx: Ctx, min_similarity: float = Query(default=0.30, ge=0, le=1)) -> list[dict]:
    return architecture.duplicates(ctx, min_similarity)
