"""pending signups table

Revision ID: a2d94f1e3c88
Revises: f8c02d4b9e71
Create Date: 2026-04-01 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = 'a2d94f1e3c88'
down_revision: Union[str, Sequence[str], None] = 'f8c02d4b9e71'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'pending_signups',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('email', sa.String(), nullable=False),
        sa.Column('hashed_password', sa.String(), nullable=False),
        sa.Column('name', sa.String(), nullable=True),
        sa.Column('phone_number', sa.String(), nullable=True),
        sa.Column('otp_hash', sa.String(), nullable=False),
        sa.Column('otp_expires_at', sa.TIMESTAMP(timezone=True), nullable=False),
        sa.Column('otp_last_sent_at', sa.TIMESTAMP(timezone=True), nullable=False),
        sa.Column('created_at', sa.TIMESTAMP(timezone=True), nullable=False,
                  server_default=sa.text('now()')),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_pending_signups_email', 'pending_signups', ['email'], unique=True)
    op.create_index('ix_pending_signups_phone', 'pending_signups', ['phone_number'], unique=True)

    # Remove OTP columns from users — they're no longer needed there
    op.drop_column('users', 'otp_hash')
    op.drop_column('users', 'otp_expires_at')
    op.drop_column('users', 'otp_last_sent_at')


def downgrade() -> None:
    op.add_column('users', sa.Column('otp_last_sent_at', sa.TIMESTAMP(timezone=True), nullable=True))
    op.add_column('users', sa.Column('otp_expires_at', sa.TIMESTAMP(timezone=True), nullable=True))
    op.add_column('users', sa.Column('otp_hash', sa.String(), nullable=True))
    op.drop_index('ix_pending_signups_phone', table_name='pending_signups')
    op.drop_index('ix_pending_signups_email', table_name='pending_signups')
    op.drop_table('pending_signups')
