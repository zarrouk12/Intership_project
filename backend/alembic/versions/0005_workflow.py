"""Circuit de décision : auteur de la soumission et version décidée

Revision ID: 0005_workflow
Revises: 0004_securite
"""
from __future__ import annotations

import sqlalchemy as sa

from alembic import op

revision = "0005_workflow"
down_revision = "0004_securite"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("document", sa.Column("submitted_by_id", sa.Integer(), nullable=True))
    op.add_column("document", sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key(
        "fk_document_submitted_by", "document", "app_user", ["submitted_by_id"], ["id"], ondelete="SET NULL"
    )
    op.add_column("approval", sa.Column("version_number", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("approval", "version_number")
    op.drop_constraint("fk_document_submitted_by", "document", type_="foreignkey")
    op.drop_column("document", "submitted_at")
    op.drop_column("document", "submitted_by_id")
