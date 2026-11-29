"""consentimientos

Revision ID: c8f1a2b3d4e5
Revises: e14306505ff8
Create Date: 2026-11-29 12:40:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c8f1a2b3d4e5'
down_revision: Union[str, Sequence[str], None] = 'e14306505ff8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'consentimientos',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('estudiante_id', sa.Integer(), nullable=False),
        sa.Column('aceptado', sa.Boolean(), server_default=sa.text('false'), nullable=False),
        sa.Column('fecha_aceptacion', sa.DateTime(timezone=True), nullable=True),
        sa.Column('version_politica', sa.String(length=20), server_default='v1', nullable=False),
        sa.Column('creado_en', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['estudiante_id'], ['estudiantes.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('estudiante_id', 'version_politica', name='uq_consentimientos_estudiante_version'),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table('consentimientos')
