"""Print the OpenAPI document used to generate the TypeScript types."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from slopstar_api.main import build_app


def render() -> str:
    # Building the document contacts neither Redis nor YouTube.
    with TemporaryDirectory() as directory:
        return json.dumps(build_app(Path(directory)).openapi(), indent=2) + "\n"


if __name__ == "__main__":
    print(render(), end="")
