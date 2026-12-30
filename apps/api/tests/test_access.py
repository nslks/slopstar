from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

Connect = Callable[..., TestClient]
CLAIM = {"clientId": "client-one", "videoId": None}


@pytest.mark.parametrize("host", ["localhost:4040", "127.0.0.1:4040", "[::1]:4040", "LOCALHOST"])
def test_answers_local_names(connect_services: Connect, host: str) -> None:
    assert connect_services().get("/api/health", headers={"Host": host}).status_code == 200


@pytest.mark.parametrize(
    "host", ["192.168.0.10:4040", "evil.example", "localhost.evil.example", "", "[", "a@b:1"]
)
def test_rejects_other_names(connect_services: Connect, host: str) -> None:
    response = connect_services().get("/api/health", headers={"Host": host})
    assert (response.status_code, response.json()) == (400, {"detail": "invalid_host"})


@pytest.mark.parametrize(
    "origin",
    ["https://evil.example", "http://localhost:3000", "http://127.0.0.1:4040", "null"],
)
def test_rejects_changes_by_other_websites(connect_services: Connect, origin: str) -> None:
    client = connect_services()
    response = client.put("/api/session", json=CLAIM, headers={"Origin": origin})
    assert (response.status_code, response.json()) == (403, {"detail": "foreign_origin"})
    # Nothing was changed, so another tab can take control.
    other = {**CLAIM, "clientId": "client-two"}
    own = {"Origin": "http://localhost:4040"}
    assert client.put("/api/session", json=other, headers=own).status_code == 204


def test_keeps_other_websites_from_reading_or_embedding(connect_services: Connect) -> None:
    headers = connect_services().get("/api/library/entries").headers
    assert "access-control-allow-origin" not in headers
    assert headers["content-security-policy"] == "frame-ancestors 'none'"
    assert headers["cross-origin-resource-policy"] == "same-origin"
