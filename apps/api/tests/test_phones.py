import subprocess
from collections.abc import Callable, Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from redis import Redis

from slopstar_api.phone_server import create_guest_app
from slopstar_api.phones import PhoneLink
from slopstar_api.phones.certificate import create_certificate
from slopstar_api.phones.storage import INVITATION, RedisMailbox
from slopstar_api.queue import connect_for_requests

ADDRESS = "https://192.168.0.10:4443"
Connect = Callable[..., TestClient]


@pytest.fixture
def redis() -> Iterator[Redis]:
    connection = connect_for_requests()
    connection.flushdb()
    yield connection
    connection.flushdb()


@pytest.fixture
def phone(redis: Redis, tmp_path: Path) -> Iterator[TestClient]:
    (tmp_path / "assets").mkdir()
    (tmp_path / "phone.html").write_text("join")
    (tmp_path / "index.html").write_text("game")
    app = create_guest_app(RedisMailbox(redis), ADDRESS, tmp_path)
    with TestClient(app, base_url=ADDRESS) as client:
        yield client


@pytest.fixture
def screen(redis: Redis, connect_services: Connect) -> TestClient:
    return connect_services(phones=PhoneLink(RedisMailbox(redis)))


def token_of(screen: TestClient) -> str:
    invitation = screen.post("/api/phones/invitation").json()
    url, token = invitation["url"].split("/#")
    assert url == ADDRESS
    assert invitation["qrCode"].startswith("data:image/svg+xml")
    return str(token)


def test_introduces_a_phone_to_the_game(screen: TestClient, phone: TestClient) -> None:
    assert screen.get("/api/phones").json() == {"available": True}
    guest = phone.post("/guest/join", json={"token": token_of(screen)}).json()
    offer = {**guest, "description": "offer"}
    assert phone.post("/guest/offer", json=offer).status_code == 204
    assert screen.post("/api/phones/offers/take").json() == [
        {"guestId": guest["guestId"], "description": "offer"}
    ]
    assert screen.post("/api/phones/offers/take").json() == []
    assert phone.post("/guest/answer", json=guest).json() == {"description": None}
    url = f"/api/phones/guests/{guest['guestId']}"
    assert screen.put(f"{url}/answer", json={"description": "answer"}).status_code == 204
    assert phone.post("/guest/answer", json=guest).json() == {"description": "answer"}

    # Withdrawing the invitation keeps the phone, dismissing it does not.
    screen.delete("/api/phones/invitation")
    assert phone.post("/guest/offer", json=offer).status_code == 204
    screen.delete(url)
    assert phone.post("/guest/offer", json=offer).json() == {"detail": "invalid_guest"}
    assert screen.put(f"{url}/answer", json={"description": "x"}).status_code == 404


def test_only_the_current_invitation_works(
    screen: TestClient, phone: TestClient, redis: Redis
) -> None:
    def join(token: str) -> int:
        return int(phone.post("/guest/join", json={"token": token}).status_code)

    first = token_of(screen)
    second = token_of(screen)
    assert (join(first), join(""), join(second)) == (403, 403, 200)
    assert 0 < int(str(redis.ttl(INVITATION))) <= 600
    redis.delete(INVITATION)  # expired
    assert join(second) == 403
    third = token_of(screen)
    screen.delete("/api/phones/invitation")
    assert join(third) == 403


def test_limits_the_guests_of_an_invitation(screen: TestClient, phone: TestClient) -> None:
    token = token_of(screen)
    codes = [phone.post("/guest/join", json={"token": token}).status_code for _ in range(9)]
    assert codes == [200] * 8 + [409]


def test_guests_cannot_act_for_others(screen: TestClient, phone: TestClient) -> None:
    token = token_of(screen)
    one = phone.post("/guest/join", json={"token": token}).json()
    two = phone.post("/guest/join", json={"token": token}).json()
    mixed = {"guestId": one["guestId"], "secret": two["secret"]}
    assert phone.post("/guest/answer", json=mixed).status_code == 403
    assert phone.post("/guest/offer", json={**mixed, "description": "x"}).status_code == 403


def test_phones_reach_nothing_but_their_page(phone: TestClient) -> None:
    page = phone.get("/")
    assert page.text == "join"
    assert page.headers["cache-control"] == "no-store"
    for path in ("/index.html", "/api/library/entries", "/api/phones", "/docs", "/openapi.json"):
        assert phone.get(path).status_code == 404
    foreign = {"Origin": "https://evil.example"}
    assert phone.post("/guest/join", json={"token": "x"}, headers=foreign).status_code == 403
    assert phone.post("/guest/join", content=b"x" * 30_000).status_code == 413


def test_offers_no_phones_without_their_service(screen: TestClient) -> None:
    assert screen.get("/api/phones").json() == {"available": False}
    assert screen.post("/api/phones/invitation").status_code == 503


def test_reuses_the_certificate_of_an_address(tmp_path: Path) -> None:
    _, certificate = create_certificate(tmp_path, "192.168.0.10")
    first = certificate.read_text()
    create_certificate(tmp_path, "192.168.0.10")
    assert certificate.read_text() == first
    create_certificate(tmp_path, "karaoke.local")
    command = ["openssl", "x509", "-noout", "-ext", "subjectAltName", "-in", str(certificate)]
    names = subprocess.run(command, capture_output=True, text=True, check=True).stdout
    assert "DNS:karaoke.local" in names
