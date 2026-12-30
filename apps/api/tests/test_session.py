from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from slopstar_api.session import GameSession, SessionBusyError

Connect = Callable[..., TestClient]
VIDEO = "abcdefghi-_"


class Clock:
    now = 0.0

    def __call__(self) -> float:
        return self.now


def test_only_one_of_many_simultaneous_claims_wins() -> None:
    session = GameSession()

    def claim(number: int) -> bool:
        try:
            session.claim(f"client-{number}", None)
        except SessionBusyError:
            return False
        return True

    with ThreadPoolExecutor(8) as pool:
        assert sum(pool.map(claim, range(50))) == 1


def test_an_abandoned_session_expires_unless_it_is_renewed() -> None:
    clock = Clock()
    session = GameSession(clock)
    session.claim("one", VIDEO)
    clock.now = 14
    session.claim("one", VIDEO)
    clock.now = 28
    with pytest.raises(SessionBusyError):
        session.claim("two", None)
    assert session.is_playing(VIDEO)
    clock.now = 29
    assert not session.is_playing(VIDEO)
    session.claim("two", None)
    with pytest.raises(SessionBusyError):
        session.claim("one", None)


def test_controls_the_game_through_http(connect_services: Connect) -> None:
    client = connect_services()
    one = {"clientId": "client-one", "videoId": VIDEO}
    two = {"clientId": "client-two", "videoId": None}
    assert client.put("/api/session", json=one).status_code == 204
    busy = client.put("/api/session", json=two)
    assert (busy.status_code, busy.json()) == (409, {"detail": "session_busy"})
    client.post("/api/session/release", json={"clientId": "client-two"})
    assert client.put("/api/session", json=two).status_code == 409
    client.post("/api/session/release", json={"clientId": "client-one"})
    assert client.put("/api/session", json=two).status_code == 204
    assert client.put("/api/session", json={**one, "videoId": "x"}).status_code == 422
