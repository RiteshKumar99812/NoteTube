"""notes transcript chunks and embeddings

Revision ID: c4f82e1a7b39
Revises: b7e1c3d9f042
Create Date: 2026-06-01 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision: str = 'c4f82e1a7b39'
down_revision: Union[str, Sequence[str], None] = 'b7e1c3d9f042'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('notes', sa.Column('transcript_chunks', JSONB, nullable=True))
    op.add_column('notes', sa.Column('chunk_embeddings', JSONB, nullable=True))


def downgrade() -> None:
    op.drop_column('notes', 'chunk_embeddings')
    op.drop_column('notes', 'transcript_chunks')
