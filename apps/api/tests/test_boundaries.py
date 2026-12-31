"""Prove that the Import Linter contracts reject violations in a copy of the source."""

import os
import shutil
import subprocess
import tomllib
from fnmatch import fnmatchcase
from pathlib import Path

import pytest

ROOT = Path(__file__).parents[3]
SOURCES = {"slopstar_api": "apps/api/src", "slopstar_worker": "apps/worker/src"}


def lint(tmp_path: Path, module: str = "", statement: str = "") -> subprocess.CompletedProcess[str]:
    for package, source in SOURCES.items():
        shutil.copytree(ROOT / source / package, tmp_path / package)
    if module:
        with (tmp_path / module).open("a") as file:
            file.write(f"\n{statement}\n")
    return subprocess.run(
        ["lint-imports", "--no-cache", str(ROOT / "pyproject.toml")],
        cwd=tmp_path,
        env=os.environ | {"PYTHONPATH": str(tmp_path), "COLUMNS": "200"},
        capture_output=True,
        text=True,
    )


@pytest.mark.parametrize(
    ("module", "statement"),
    [
        ("", ""),
        ("slopstar_api/main.py", "import slopstar_api.library.storage"),
        ("slopstar_api/library/storage.py", "import slopstar_api.settings"),
        ("slopstar_worker/main.py", "import slopstar_api.library"),
    ],
)
def test_accepts_permitted_imports(tmp_path: Path, module: str, statement: str) -> None:
    result = lint(tmp_path, module, statement)
    assert result.returncode == 0, result.stdout + result.stderr


@pytest.mark.parametrize(
    ("module", "statement", "contract"),
    [
        ("slopstar_api/library/_domain.py", "import sqlalchemy", "Domain rules stay free"),
        ("slopstar_api/library/_service.py", "import httpx", "Domain rules stay free"),
        ("slopstar_api/phones/_service.py", "import segno", "Domain rules stay free"),
        ("slopstar_api/processing/_service.py", "import rq", "Domain rules stay free"),
        ("slopstar_api/session/_service.py", "import fastapi", "Domain rules stay free"),
        ("slopstar_api/settings/_domain.py", "import pydantic", "Domain rules stay free"),
        ("slopstar_worker/charting.py", "import slopstar_worker.models", "Charting rules know no"),
        ("slopstar_worker/charting.py", "import subprocess", "Charting rules know no"),
        ("slopstar_api/queue.py", "import slopstar_api.library.oembed", "Only the startup modules"),
        (
            "slopstar_api/library/_domain.py",
            "import slopstar_api.database",
            "Domain rules stay free",
        ),
        ("slopstar_api/library/storage.py", "import slopstar_api.settings._domain", "Contexts use"),
        ("slopstar_worker/main.py", "import slopstar_api.library._domain", "Contexts use"),
        (
            "slopstar_api/queue.py",
            "import slopstar_api.library.storage",
            "Only the startup modules",
        ),
        ("slopstar_api/database.py", "import slopstar_worker.main", "The application does not"),
        (
            "slopstar_api/database.py",
            "import slopstar_api.library",
            "Modules have no import cycles",
        ),
    ],
)
def test_rejects_forbidden_imports(
    tmp_path: Path, module: str, statement: str, contract: str
) -> None:
    result = lint(tmp_path, module, statement)
    assert result.returncode != 0
    broken = [line for line in result.stdout.splitlines() if line.endswith("BROKEN")]
    assert any(line.startswith(contract) for line in broken), result.stdout + result.stderr


# Published parts of a context that neither hold rules nor choose infrastructure.
PUBLISHED = {"slopstar_api.library.events", "slopstar_api.processing.song"}


def test_every_module_of_a_context_belongs_to_a_contract() -> None:
    """A new file in a context has to be private, an adapter or listed above."""
    document = tomllib.loads((ROOT / "pyproject.toml").read_text())
    contracts = {
        contract["name"]: contract for contract in document["tool"]["importlinter"]["contracts"]
    }
    covered = [
        *contracts["Domain rules stay free of frameworks and infrastructure"]["source_modules"],
        *contracts["Only the startup modules choose adapters"]["protected_modules"],
    ]
    source = ROOT / SOURCES["slopstar_api"]
    modules = {
        ".".join(path.relative_to(source).with_suffix("").parts)
        for path in source.glob("slopstar_api/*/*.py")
        if path.stem != "__init__" and path.parent.name != "migrations"
    }
    assert "slopstar_api.library._service" in modules
    missing = {
        module for module in modules if not any(fnmatchcase(module, name) for name in covered)
    }
    assert missing == PUBLISHED
