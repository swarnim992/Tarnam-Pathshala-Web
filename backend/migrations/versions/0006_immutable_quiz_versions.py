"""Add immutable snapshots created when teachers publish a quiz."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0006_quiz_versions"
down_revision = "0005_quiz_sources"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "quiz_versions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("quiz_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("title_snapshot", sa.Text(), nullable=False),
        sa.Column("description_snapshot", sa.Text(), nullable=True),
        sa.Column("language_snapshot", sa.String(length=2), nullable=False),
        sa.Column("chapter_snapshot", sa.Text(), nullable=True),
        sa.Column("published_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("quiz_id", "version_number", name="uq_quiz_version_number"),
    )
    op.create_index("ix_quiz_versions_quiz_id", "quiz_versions", ["quiz_id"])
    op.create_table(
        "quiz_version_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("quiz_version_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("quiz_versions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("source_question_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=True),
    )
    op.create_index("ix_quiz_version_questions_quiz_version_id", "quiz_version_questions", ["quiz_version_id"])
    op.create_table(
        "quiz_version_options",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("question_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("quiz_version_questions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("option_key", sa.String(length=1), nullable=False),
        sa.Column("option_text", sa.Text(), nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=False),
        sa.Column("display_order", sa.Integer(), nullable=False),
        sa.UniqueConstraint("question_id", "option_key", name="uq_quiz_version_option_key"),
        sa.UniqueConstraint("question_id", "display_order", name="uq_quiz_version_option_order"),
    )
    op.create_index("ix_quiz_version_options_question_id", "quiz_version_options", ["question_id"])
    op.add_column("quizzes", sa.Column("current_version_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        "fk_quizzes_current_version_id_quiz_versions",
        "quizzes",
        "quiz_versions",
        ["current_version_id"],
        ["id"],
    )


def downgrade() -> None:
    op.drop_constraint("fk_quizzes_current_version_id_quiz_versions", "quizzes", type_="foreignkey")
    op.drop_column("quizzes", "current_version_id")
    op.drop_index("ix_quiz_version_options_question_id", table_name="quiz_version_options")
    op.drop_table("quiz_version_options")
    op.drop_index("ix_quiz_version_questions_quiz_version_id", table_name="quiz_version_questions")
    op.drop_table("quiz_version_questions")
    op.drop_index("ix_quiz_versions_quiz_id", table_name="quiz_versions")
    op.drop_table("quiz_versions")
