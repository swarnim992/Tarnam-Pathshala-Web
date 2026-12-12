"""Add pasted-text quiz sources."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0005_quiz_sources"
down_revision = "0004_verified_student_sessions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "quiz_sources",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("quiz_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("source_type", sa.String(length=20), server_default="pasted_text", nullable=False),
        sa.Column("label", sa.Text(), nullable=False),
        sa.Column("extracted_text", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_quiz_sources_quiz_id", "quiz_sources", ["quiz_id"])


def downgrade() -> None:
    op.drop_index("ix_quiz_sources_quiz_id", table_name="quiz_sources")
    op.drop_table("quiz_sources")
