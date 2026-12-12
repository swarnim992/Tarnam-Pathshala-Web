"""Add configurable classrooms and teacher assignments."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0002_classrooms"
down_revision = "0001_teacher_quiz_drafts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "classrooms",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("academic_session", sa.Text(), nullable=True),
        sa.Column("display_order", sa.Integer(), server_default="0", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="active", nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_classrooms_status", "classrooms", ["status"])
    op.create_index(
        "uq_classrooms_active_name_session",
        "classrooms",
        [sa.text("lower(name)"), sa.text("coalesce(academic_session, '')")],
        unique=True,
        postgresql_where=sa.text("status = 'active'"),
    )
    op.create_table(
        "classroom_teachers",
        sa.Column("classroom_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("classrooms.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("teacher_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("assigned_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("assigned_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="active", nullable=False),
    )
    op.create_index("ix_classroom_teachers_teacher_status", "classroom_teachers", ["teacher_id", "status"])


def downgrade() -> None:
    op.drop_index("ix_classroom_teachers_teacher_status", table_name="classroom_teachers")
    op.drop_table("classroom_teachers")
    op.drop_index("uq_classrooms_active_name_session", table_name="classrooms")
    op.drop_index("ix_classrooms_status", table_name="classrooms")
    op.drop_table("classrooms")
