"""player profile: personal data, measurements, evaluations

Revision ID: d4f6a8c0e2b4
Revises: c3d5e7f9a1b3
Create Date: 2026-08-20 12:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'd4f6a8c0e2b4'
down_revision: Union[str, None] = 'c3d5e7f9a1b3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('players', sa.Column('dni', sa.String(length=20), nullable=True))
    op.add_column('players', sa.Column('phone', sa.String(length=30), nullable=True))
    op.add_column('players', sa.Column('email', sa.String(length=255), nullable=True))
    op.add_column('players', sa.Column('address', sa.String(length=300), nullable=True))
    op.add_column('players', sa.Column('father_name', sa.String(length=100), nullable=True))
    op.add_column('players', sa.Column('father_phone', sa.String(length=30), nullable=True))
    op.add_column('players', sa.Column('father_email', sa.String(length=255), nullable=True))
    op.add_column('players', sa.Column('mother_name', sa.String(length=100), nullable=True))
    op.add_column('players', sa.Column('mother_phone', sa.String(length=30), nullable=True))
    op.add_column('players', sa.Column('mother_email', sa.String(length=255), nullable=True))

    op.create_table(
        'player_measurements',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('player_id', sa.Integer(), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('height_cm', sa.Float(), nullable=True),
        sa.Column('wingspan_cm', sa.Float(), nullable=True),
        sa.Column('weight_kg', sa.Float(), nullable=True),
        sa.Column('shoe_size', sa.Float(), nullable=True),
        sa.Column('created_by_id', sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )

    op.create_table(
        'player_evaluations',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('player_id', sa.Integer(), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('score', sa.Integer(), nullable=False),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('created_by_id', sa.Integer(), nullable=True),
        sa.CheckConstraint('score >= 1 AND score <= 5', name='ck_player_evaluation_score_range'),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )


def downgrade() -> None:
    op.drop_table('player_evaluations')
    op.drop_table('player_measurements')
    for column in (
        'mother_email', 'mother_phone', 'mother_name',
        'father_email', 'father_phone', 'father_name',
        'address', 'email', 'phone', 'dni',
    ):
        op.drop_column('players', column)
