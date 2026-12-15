"""horarios por cafetería

Revision ID: f1a2b3c4d5e6
Revises: c8f1a2b3d4e5
Create Date: 2026-12-11

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f1a2b3c4d5e6"
down_revision: str | Sequence[str] | None = "c8f1a2b3d4e5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "horarios_cafeteria",
        sa.Column("cafeteria_id", sa.Integer(), nullable=False),
        sa.Column("tipo_servicio_id", sa.Integer(), nullable=False),
        sa.Column("hora_inicio", sa.Time(), nullable=False),
        sa.Column("hora_fin", sa.Time(), nullable=False),
        sa.ForeignKeyConstraint(["cafeteria_id"], ["cafeterias.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["tipo_servicio_id"], ["tipos_servicio.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("cafeteria_id", "tipo_servicio_id"),
    )
    op.execute(
        """
        INSERT INTO horarios_cafeteria
            (cafeteria_id, tipo_servicio_id, hora_inicio, hora_fin)
        SELECT c.id, t.id, t.hora_inicio, t.hora_fin
        FROM cafeterias c
        CROSS JOIN tipos_servicio t
        ON CONFLICT DO NOTHING
        """
    )


def downgrade() -> None:
    op.drop_table("horarios_cafeteria")
