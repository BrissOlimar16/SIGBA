"""ciclo semestral de periodos

Revision ID: a1b2c3d4e5f6
Revises: f1a2b3c4d5e6
Create Date: 2026-12-14

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a1b2c3d4e5f6"
down_revision: str | Sequence[str] | None = "f1a2b3c4d5e6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("periodos", sa.Column("cerrado_en", sa.DateTime(timezone=True), nullable=True))
    op.add_column("becas", sa.Column("fecha_finalizacion", sa.DateTime(timezone=True), nullable=True))
    op.execute(
        """
        UPDATE periodos
        SET cerrado_en = now()
        WHERE activo = false AND cerrado_en IS NULL
        """
    )


def downgrade() -> None:
    op.drop_column("becas", "fecha_finalizacion")
    op.drop_column("periodos", "cerrado_en")
