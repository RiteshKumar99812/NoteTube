"""unique phone number

Revision ID: e3f91a7c2d45
Revises: 6873f6584dfe
Create Date: 2026-02-01 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'e3f91a7c2d45'
down_revision: Union[str, Sequence[str], None] = '6873f6584dfe'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Normalize any existing values first so the unique index can be built
    op.execute("UPDATE users SET phone_number = NULL WHERE phone_number = ''")
    op.create_index('ix_users_phone_number', 'users', ['phone_number'], unique=True)


def downgrade() -> None:
    op.drop_index('ix_users_phone_number', table_name='users')
