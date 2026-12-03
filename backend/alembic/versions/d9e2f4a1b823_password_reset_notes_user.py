"""password reset otp, notes user_id

Revision ID: d9e2f4a1b823
Revises: c4f82e1a7b39
Create Date: 2026-07-01 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = 'd9e2f4a1b823'
down_revision: Union[str, Sequence[str], None] = 'c4f82e1a7b39'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Password reset OTP fields
    op.add_column('users', sa.Column('reset_otp_hash', sa.String(), nullable=True))
    op.add_column('users', sa.Column('reset_otp_expires_at', sa.TIMESTAMP(timezone=True), nullable=True))

    # Link notes to users
    op.add_column('notes', sa.Column('user_id', sa.Integer(), nullable=True))
    op.create_foreign_key(
        'fk_notes_user_id', 'notes', 'users',
        ['user_id'], ['id'], ondelete='SET NULL'
    )
    op.create_index('ix_notes_user_id', 'notes', ['user_id'])


def downgrade() -> None:
    op.drop_index('ix_notes_user_id', table_name='notes')
    op.drop_constraint('fk_notes_user_id', 'notes', type_='foreignkey')
    op.drop_column('notes', 'user_id')
    op.drop_column('users', 'reset_otp_expires_at')
    op.drop_column('users', 'reset_otp_hash')
