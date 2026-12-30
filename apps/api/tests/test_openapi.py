from pathlib import Path

from slopstar_api.openapi import render


def test_committed_document_matches_the_api() -> None:
    document = Path(__file__).parents[3] / "packages/shared/openapi.json"
    assert document.read_text() == render(), "Run make types and commit the result"
