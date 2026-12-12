"""Add public quiz timing and anonymous participant attempts."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0008_public_quiz_attempts"
down_revision = "0007_question_source_refs"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("quizzes", sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("quizzes", sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True))
    op.create_table(
        "quiz_attempts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("participant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("participants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("quiz_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("quiz_version_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("quiz_versions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("correct_count", sa.Integer(), nullable=False),
        sa.Column("question_count", sa.Integer(), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("participant_id", "quiz_id", name="uq_attempt_participant_quiz"),
    )
    op.create_index("ix_quiz_attempts_participant_id", "quiz_attempts", ["participant_id"])
    op.create_index("ix_quiz_attempts_quiz_id", "quiz_attempts", ["quiz_id"])
    op.create_index("ix_quiz_attempts_quiz_version_id", "quiz_attempts", ["quiz_version_id"])
    op.create_table(
        "student_answers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("attempt_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("quiz_attempts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("question_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("quiz_version_questions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("selected_option_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("quiz_version_options.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_correct", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.UniqueConstraint("attempt_id", "question_id", name="uq_student_answer_attempt_question"),
    )
    op.create_index("ix_student_answers_attempt_id", "student_answers", ["attempt_id"])


def downgrade() -> None:
    op.drop_index("ix_student_answers_attempt_id", table_name="student_answers")
    op.drop_table("student_answers")
    op.drop_index("ix_quiz_attempts_quiz_version_id", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_quiz_id", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_participant_id", table_name="quiz_attempts")
    op.drop_table("quiz_attempts")
    op.drop_column("quizzes", "ended_at")
    op.drop_column("quizzes", "starts_at")
