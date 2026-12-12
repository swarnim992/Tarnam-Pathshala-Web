"""Bind authored questions and published snapshots to their source text."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0007_question_source_refs"
down_revision = "0006_quiz_versions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("questions", sa.Column("source_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        "fk_questions_source_id_quiz_sources",
        "questions",
        "quiz_sources",
        ["source_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_questions_source_id", "questions", ["source_id"])
    op.add_column("quiz_version_questions", sa.Column("source_id_snapshot", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("quiz_version_questions", sa.Column("source_label_snapshot", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("quiz_version_questions", "source_label_snapshot")
    op.drop_column("quiz_version_questions", "source_id_snapshot")
    op.drop_index("ix_questions_source_id", table_name="questions")
    op.drop_constraint("fk_questions_source_id_quiz_sources", "questions", type_="foreignkey")
    op.drop_column("questions", "source_id")
