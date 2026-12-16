"""Class tags and quiz duration; remove roster, claim codes and verified-phone columns."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0010_class_tags_timing"
down_revision = "0009_quiz_soft_delete"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # New: class tag and duration on quizzes.
    op.add_column(
        "quizzes",
        sa.Column("classroom_id", sa.Uuid(), sa.ForeignKey("classrooms.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_quizzes_classroom_id", "quizzes", ["classroom_id"])
    op.add_column("quizzes", sa.Column("duration_minutes", sa.Integer(), nullable=True))

    # Removed: roster memberships and claim-code / verified-phone columns.
    op.drop_index("uq_active_classroom_participant", table_name="classroom_memberships")
    op.drop_index("ix_classroom_memberships_participant_id", table_name="classroom_memberships")
    op.drop_index("ix_classroom_memberships_classroom_id", table_name="classroom_memberships")
    op.drop_table("classroom_memberships")

    # Roster-only placeholder profiles (no mobile number, no session, no attempt) are meaningless now.
    op.execute(
        """
        DELETE FROM participants p
        WHERE p.mobile_e164 IS NULL
          AND NOT EXISTS (SELECT 1 FROM participant_sessions s WHERE s.participant_id = p.id)
          AND NOT EXISTS (SELECT 1 FROM quiz_attempts a WHERE a.participant_id = p.id)
        """
    )
    op.drop_index("uq_verified_active_participant_mobile", table_name="participants")
    op.drop_index("uq_participants_claim_code_hash", table_name="participants")
    op.drop_index("uq_participants_auth_user_id", table_name="participants")
    op.drop_column("participants", "claimed_at")
    op.drop_column("participants", "claim_code_expires_at")
    op.drop_column("participants", "claim_code_hash")
    op.drop_column("participants", "auth_user_id")
    op.drop_column("participants", "mobile_verified_at")


def downgrade() -> None:
    # Roster data and deleted placeholder profiles are not restored.
    op.add_column("participants", sa.Column("mobile_verified_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("participants", sa.Column("auth_user_id", sa.Uuid(), nullable=True))
    op.add_column("participants", sa.Column("claim_code_hash", sa.String(length=64), nullable=True))
    op.add_column("participants", sa.Column("claim_code_expires_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("participants", sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("uq_participants_auth_user_id", "participants", ["auth_user_id"], unique=True)
    op.create_index("uq_participants_claim_code_hash", "participants", ["claim_code_hash"], unique=True)
    op.create_index(
        "uq_verified_active_participant_mobile",
        "participants",
        ["mobile_e164"],
        unique=True,
        postgresql_where=sa.text("status = 'active' AND mobile_verified_at IS NOT NULL AND mobile_e164 IS NOT NULL"),
    )
    op.create_table(
        "classroom_memberships",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("classroom_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("participant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("participants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="active", nullable=False),
        sa.Column("assigned_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("joined_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_classroom_memberships_classroom_id", "classroom_memberships", ["classroom_id"])
    op.create_index("ix_classroom_memberships_participant_id", "classroom_memberships", ["participant_id"])
    op.create_index(
        "uq_active_classroom_participant",
        "classroom_memberships",
        ["classroom_id", "participant_id"],
        unique=True,
        postgresql_where=sa.text("status = 'active'"),
    )
    op.drop_column("quizzes", "duration_minutes")
    op.drop_index("ix_quizzes_classroom_id", table_name="quizzes")
    op.drop_column("quizzes", "classroom_id")
