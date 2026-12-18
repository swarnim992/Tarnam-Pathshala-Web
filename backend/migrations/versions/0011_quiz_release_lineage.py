"""Whole-day closing flag and re-release lineage on quizzes."""

from alembic import op
import sqlalchemy as sa


revision = "0011_quiz_release_lineage"
down_revision = "0010_class_tags_timing"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("quizzes", sa.Column("closes_end_of_day", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column(
        "quizzes",
        sa.Column("released_from_quiz_id", sa.Uuid(), sa.ForeignKey("quizzes.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_quizzes_released_from_quiz_id", "quizzes", ["released_from_quiz_id"])


def downgrade() -> None:
    op.drop_index("ix_quizzes_released_from_quiz_id", table_name="quizzes")
    op.drop_column("quizzes", "released_from_quiz_id")
    op.drop_column("quizzes", "closes_end_of_day")
