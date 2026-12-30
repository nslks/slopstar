"""Remember how long a prepared song is."""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade() -> None:
    op.add_column("library_entry", sa.Column("duration_ms", sa.Integer()))
