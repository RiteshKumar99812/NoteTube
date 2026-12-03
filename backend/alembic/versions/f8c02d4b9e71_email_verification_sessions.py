"""email verification, sessions, location

Revision ID: f8c02d4b9e71
Revises: e3f91a7c2d45
Create Date: 2026-03-01 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f8c02d4b9e71'
down_revision: Union[str, Sequence[str], None] = 'e3f91a7c2d45'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # users: email verification + security + location
    op.add_column('users', sa.Column('email_verified', sa.Boolean(), nullable=False, server_default=sa.text('false')))
    op.add_column('users', sa.Column('otp_hash', sa.String(), nullable=True))
    op.add_column('users', sa.Column('otp_expires_at', sa.TIMESTAMP(timezone=True), nullable=True))
    op.add_column('users', sa.Column('otp_last_sent_at', sa.TIMESTAMP(timezone=True), nullable=True))
    op.add_column('users', sa.Column('failed_login_attempts', sa.Integer(), nullable=False, server_default=sa.text('0')))
    op.add_column('users', sa.Column('last_latitude', sa.Float(), nullable=True))
    op.add_column('users', sa.Column('last_longitude', sa.Float(), nullable=True))
    op.add_column('users', sa.Column('last_device_name', sa.String(), nullable=True))

    # Existing accounts get the benefit of the doubt
    op.execute("UPDATE users SET email_verified = true")

    # sessions table
    op.create_table(
        'user_sessions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('token_id', sa.String(), nullable=False),
        sa.Column('device_name', sa.String(), nullable=True),
        sa.Column('user_agent', sa.String(), nullable=True),
        sa.Column('ip_address', sa.String(), nullable=True),
        sa.Column('latitude', sa.Float(), nullable=True),
        sa.Column('longitude', sa.Float(), nullable=True),
        sa.Column('created_at', sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('last_active_at', sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('revoked', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('revoked_reason', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_user_sessions_user_id', 'user_sessions', ['user_id'])
    op.create_index('ix_user_sessions_token_id', 'user_sessions', ['token_id'], unique=True)


def downgrade() -> None:
    op.drop_index('ix_user_sessions_token_id', table_name='user_sessions')
    op.drop_index('ix_user_sessions_user_id', table_name='user_sessions')
    op.drop_table('user_sessions')
    op.drop_column('users', 'last_device_name')
    op.drop_column('users', 'last_longitude')
    op.drop_column('users', 'last_latitude')
    op.drop_column('users', 'failed_login_attempts')
    op.drop_column('users', 'otp_last_sent_at')
    op.drop_column('users', 'otp_expires_at')
    op.drop_column('users', 'otp_hash')
    op.drop_column('users', 'email_verified')
