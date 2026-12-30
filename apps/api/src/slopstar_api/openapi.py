"""Print the OpenAPI document used to generate the TypeScript types."""

import json

from redis import Redis

from slopstar_api.main import create_app
from slopstar_api.queue import QueueProbe


def render() -> str:
    # Building the document never contacts Redis.
    return json.dumps(create_app(QueueProbe(Redis())).openapi(), indent=2) + "\n"


if __name__ == "__main__":
    print(render(), end="")
