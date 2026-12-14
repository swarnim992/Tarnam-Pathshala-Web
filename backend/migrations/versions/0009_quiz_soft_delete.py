"""Add soft deletion to quizzes."""

from alembic import op
import sqlalchemy as sa


revision = "0009_quiz_soft_delete"
down_revision = "0008_public_quiz_attempts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("quizzes", sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False))
    op.create_index("ix_quizzes_is_active", "quizzes", ["is_active"])


def downgrade() -> None:
    op.drop_index("ix_quizzes_is_active", table_name="quizzes")
    op.drop_column("quizzes", "is_active")
