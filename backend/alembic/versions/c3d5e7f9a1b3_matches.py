"""matches schema

Revision ID: c3d5e7f9a1b3
Revises: b2e4f6a8c0d2
Create Date: 2026-06-05 12:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'c3d5e7f9a1b3'
down_revision: Union[str, None] = 'b2e4f6a8c0d2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'matches',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('team_id', sa.Integer(), nullable=False),
        sa.Column('opponent', sa.String(length=120), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('location', sa.String(length=200), nullable=True),
        sa.Column('score_us', sa.Integer(), nullable=True),
        sa.Column('score_them', sa.Integer(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['team_id'], ['teams.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )

    op.create_table(
        'match_events',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('match_id', sa.Integer(), nullable=False),
        sa.Column('player_id', sa.Integer(), nullable=False),
        sa.Column('event_type', sa.Enum(
            'rebound', 'assist', 'steal', 'turnover', 'block', 'foul',
            name='eventtype', native_enum=False,
        ), nullable=False),
        sa.Column('quarter', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('CURRENT_TIMESTAMP')),
        sa.ForeignKeyConstraint(['match_id'], ['matches.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_match_events_match_player', 'match_events', ['match_id', 'player_id'])

    op.create_table(
        'shot_attempts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('match_id', sa.Integer(), nullable=False),
        sa.Column('player_id', sa.Integer(), nullable=False),
        sa.Column('shot_type', sa.Enum(
            'two_point', 'three_point', 'free_throw',
            name='shottype', native_enum=False,
        ), nullable=False),
        sa.Column('zone', sa.Enum(
            'paint_left', 'paint_center', 'paint_right',
            'mid_left', 'mid_center', 'mid_right',
            'three_left', 'three_center', 'three_right',
            'corner_left', 'corner_right',
            name='shotzone', native_enum=False,
        ), nullable=True),
        sa.Column('made', sa.Boolean(), server_default=sa.text('false'), nullable=False),
        sa.Column('quarter', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('CURRENT_TIMESTAMP')),
        sa.ForeignKeyConstraint(['match_id'], ['matches.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_shot_attempts_match_player', 'shot_attempts', ['match_id', 'player_id'])


def downgrade() -> None:
    op.drop_index('ix_shot_attempts_match_player', table_name='shot_attempts')
    op.drop_table('shot_attempts')
    op.drop_index('ix_match_events_match_player', table_name='match_events')
    op.drop_table('match_events')
    op.drop_table('matches')
