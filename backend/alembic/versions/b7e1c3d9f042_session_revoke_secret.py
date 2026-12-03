"""session revoke secret

Revision ID: b7e1c3d9f042
Revises: a2d94f1e3c88
Create Date: 2026-05-01 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = 'b7e1c3d9f042'
down_revision: Union[str, Sequence[str], None] = 'a2d94f1e3c88'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('user_sessions', sa.Column('revoke_secret', sa.String(), nullable=True))
    op.create_index('ix_user_sessions_revoke_secret', 'user_sessions', ['revoke_secret'], unique=True)


def downgrade() -> None:
    op.drop_index('ix_user_sessions_revoke_secret', table_name='user_sessions')
    op.drop_column('user_sessions', 'revoke_secret')
