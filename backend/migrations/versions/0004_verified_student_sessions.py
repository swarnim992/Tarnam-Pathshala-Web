"""Add one-time roster claim codes and hashed student sessions."""

from alembic import op
import sqlalchemy as sa


revision = "0004_verified_student_sessions"
down_revision = "0003_student_enrollment"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "audit_logs",
        sa.Column("actor_participant_id", sa.Uuid(), sa.ForeignKey("participants.id", ondelete="SET NULL"), nullable=True),
    )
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
        "participant_sessions",
        sa.Column("id", sa.Uuid(), primary_key=True, nullable=False),
        sa.Column("participant_id", sa.Uuid(), sa.ForeignKey("participants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_participant_sessions_participant_id", "participant_sessions", ["participant_id"])
    op.create_index("ix_participant_sessions_participant_expires", "participant_sessions", ["participant_id", "expires_at"])


def downgrade() -> None:
    op.drop_index("ix_participant_sessions_participant_expires", table_name="participant_sessions")
    op.drop_index("ix_participant_sessions_participant_id", table_name="participant_sessions")
    op.drop_table("participant_sessions")
    op.drop_index("uq_verified_active_participant_mobile", table_name="participants")
    op.drop_index("uq_participants_claim_code_hash", table_name="participants")
    op.drop_index("uq_participants_auth_user_id", table_name="participants")
    op.drop_column("participants", "claimed_at")
    op.drop_column("participants", "claim_code_expires_at")
    op.drop_column("participants", "claim_code_hash")
    op.drop_column("participants", "auth_user_id")
    op.drop_column("audit_logs", "actor_participant_id")
