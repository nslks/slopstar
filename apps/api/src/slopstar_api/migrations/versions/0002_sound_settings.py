"""Create the sound preferences."""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"

VOLUMES = (
    "master",
    "backing",
    "vocals",
    "microphone_1",
    "microphone_2",
    "microphone_3",
    "microphone_4",
    "effects",
    "menu_music",
)


def upgrade() -> None:
    op.create_table(
        "sound_settings",
        sa.Column("id", sa.Integer(), primary_key=True),
        *(sa.Column(name, sa.Integer(), nullable=False) for name in VOLUMES),
        sa.Column("effects_enabled", sa.Boolean(), nullable=False),
        sa.Column("menu_music_enabled", sa.Boolean(), nullable=False),
        sa.CheckConstraint("id = 1", name="only_row"),
        *(
            sa.CheckConstraint(f"{name} BETWEEN 0 AND 100", name=f"{name}_range")
            for name in VOLUMES
        ),
    )
