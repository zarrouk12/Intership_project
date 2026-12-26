"""Sécurité et intégrité : sessions révocables, tentatives de connexion, codes uniques

S'applique sur une base peuplée : les codes en double sont renumérotés et les phases ou
statuts hors référentiel ramenés à leur valeur initiale avant la pose des contraintes.

Revision ID: 0004_securite
Revises: 0003_rbac_dynamique
"""
from __future__ import annotations

import sqlalchemy as sa

from alembic import op

revision = "0004_securite"
down_revision = "0003_rbac_dynamique"
branch_labels = None
depends_on = None

PHASES = "'qualification', 'cadrage', 'poc', 'pilote', 'production'"
CHECKS = [
    ("opportunity", "phase", "qualification", PHASES),
    ("opportunity", "status", "brouillon",
     "'brouillon', 'evalue', 'business_case', 'approuve', 'en_poc', 'rejete', 'en_attente'"),
    ("project", "phase", "cadrage", PHASES),
    ("project", "status", "actif", "'actif', 'suspendu', 'en_run', 'termine', 'arrete'"),
    ("document", "status", "brouillon",
     "'brouillon', 'soumis', 'approuve', 'rejete', 'en_revision'"),
]


def _renumber(table: str) -> None:
    """Le premier porteur garde son code ; les suivants prennent la suite de la série."""
    connection = op.get_bind()
    duplicates = connection.execute(sa.text(f"""
        SELECT id, organization_id, code FROM (
            SELECT id, organization_id, code,
                   row_number() OVER (PARTITION BY organization_id, code ORDER BY id) AS rang
            FROM {table}
        ) t WHERE rang > 1 ORDER BY id
    """)).all()
    for row_id, organization_id, code in duplicates:
        stem = code.rsplit("-", 1)[0]
        used = {
            value for (value,) in connection.execute(
                sa.text(f"SELECT code FROM {table} WHERE organization_id = :org"),
                {"org": organization_id},
            )
        }
        number = max(
            [int(c.rsplit("-", 1)[1]) for c in used
             if c.startswith(f"{stem}-") and c.rsplit("-", 1)[1].isdigit()] or [0]
        ) + 1
        connection.execute(
            sa.text(f"UPDATE {table} SET code = :code WHERE id = :id"),
            {"code": f"{stem}-{number:03d}", "id": row_id},
        )


def upgrade() -> None:
    op.add_column("app_user", sa.Column("token_version", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("organization", sa.Column("scoring_weights", sa.JSON(), nullable=True))

    op.create_table(
        "login_attempt",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("ip_address", sa.String(60), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    for column in ("email", "ip_address", "created_at"):
        op.create_index(f"ix_login_attempt_{column}", "login_attempt", [column])

    op.create_table(
        "code_sequence",
        sa.Column("organization_id", sa.Integer(), nullable=False),
        sa.Column("prefix", sa.String(10), nullable=False),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("last_value", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organization.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("organization_id", "prefix", "year"),
    )

    _renumber("opportunity")
    _renumber("project")
    op.execute("""
        UPDATE document d SET code = 'FICHE-' || o.code
        FROM opportunity o WHERE o.id = d.opportunity_id AND d.doc_type = 'fiche_projet'
    """)
    _renumber("document")
    op.execute("""
        UPDATE version v SET number = t.rang FROM (
            SELECT id, row_number() OVER (PARTITION BY document_id ORDER BY number, id) AS rang FROM version
        ) t WHERE t.id = v.id AND v.document_id IN (
            SELECT document_id FROM version GROUP BY document_id, number HAVING count(*) > 1
        )
    """)
    op.execute("""
        UPDATE document d SET current_version = t.n
        FROM (SELECT document_id, max(number) AS n FROM version GROUP BY document_id) t
        WHERE t.document_id = d.id
    """)
    for table in ("opportunity", "project", "document"):
        op.create_unique_constraint(f"uq_{table}_org_code", table, ["organization_id", "code"])
    op.create_unique_constraint("uq_version_document_number", "version", ["document_id", "number"])

    for table, column, fallback, allowed in CHECKS:
        op.execute(f"UPDATE {table} SET {column} = '{fallback}' WHERE {column} NOT IN ({allowed})")
        op.create_check_constraint(f"ck_{table}_{column}", table, f"{column} IN ({allowed})")


def downgrade() -> None:
    for table, column, _, _ in CHECKS:
        op.drop_constraint(f"ck_{table}_{column}", table, type_="check")
    op.drop_constraint("uq_version_document_number", "version", type_="unique")
    for table in ("opportunity", "project", "document"):
        op.drop_constraint(f"uq_{table}_org_code", table, type_="unique")
    op.drop_table("code_sequence")
    op.drop_table("login_attempt")
    op.drop_column("organization", "scoring_weights")
    op.drop_column("app_user", "token_version")
