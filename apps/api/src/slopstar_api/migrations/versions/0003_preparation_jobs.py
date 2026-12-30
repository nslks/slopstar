"""Identify preparation jobs and count their retries."""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade() -> None:
    op.add_column("library_entry", sa.Column("job_id", sa.String()))
    op.execute("UPDATE library_entry SET job_id = lower(hex(randomblob(16)))")
    with op.batch_alter_table("library_entry") as table:
        table.alter_column("job_id", existing_type=sa.String(), nullable=False)
        table.add_column(sa.Column("retries", sa.Integer(), nullable=False, server_default="0"))
        table.add_column(sa.Column("not_before", sa.DateTime()))
